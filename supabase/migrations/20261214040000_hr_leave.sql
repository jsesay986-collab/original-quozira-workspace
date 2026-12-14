begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.audit_logs') is null
    or to_regprocedure('public.current_user_role()') is null
    or to_regprocedure('public.is_admin()') is null
    or to_regprocedure('public.is_staff()') is null then
    raise exception
      'Preflight failed: apply the foundation and staff profile migrations first.';
  end if;

  if to_regclass('public.leave_types') is not null
    or to_regclass('public.leave_requests') is not null
    or to_regprocedure('public.hr_leave_usage(uuid,integer)') is not null then
    raise exception
      'Preflight failed: leave management objects already exist; inspect migration state.';
  end if;
end;
$preflight$;

create table public.leave_types (
  id uuid primary key default gen_random_uuid(),
  name text not null
    check (length(trim(name)) between 1 and 120),
  is_paid boolean not null default true,
  default_entitlement_days numeric(5, 1)
    check (default_entitlement_days is null or default_entitlement_days >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index leave_types_name_uidx
  on public.leave_types (lower(name));

insert into public.leave_types (name, is_paid, default_entitlement_days)
values
  ('Annual Leave', true, 20),
  ('Sick Leave', true, 10),
  ('Unpaid Leave', false, null),
  ('Other Leave', true, null);

create table public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null
    references public.profiles (id) on delete restrict,
  leave_type_id uuid not null
    references public.leave_types (id) on delete restrict,
  start_date date not null,
  end_date date not null,
  days numeric(5, 1) not null check (days > 0 and days <= 366),
  reason text
    check (reason is null or length(reason) <= 4000),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  reviewed_by uuid
    references public.profiles (id) on delete restrict,
  reviewed_at timestamptz,
  review_note text
    check (review_note is null or length(review_note) <= 2000),
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date),
  check (days <= end_date - start_date + 1),
  check (
    status in ('pending', 'cancelled')
    or (reviewed_by is not null and reviewed_at is not null)
  )
);

create index leave_requests_employee_dates_idx
  on public.leave_requests (employee_id, start_date desc);
create index leave_requests_status_idx
  on public.leave_requests (status, start_date);

create function public.can_manage_hr()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    public.is_admin()
    or public.current_user_role() = 'manager'::public.app_role,
    false
  );
$$;

create function public.ensure_leave_employee_is_staff()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  employee_role public.app_role;
  employee_status public.profile_status;
begin
  select profile.role, profile.status
  into employee_role, employee_status
  from public.profiles as profile
  where profile.id = new.employee_id;

  if not found
    or employee_role not in (
      'super_admin'::public.app_role,
      'admin'::public.app_role,
      'manager'::public.app_role,
      'employee'::public.app_role,
      'accountant'::public.app_role
    )
    or employee_status <> 'active'::public.profile_status then
    raise exception 'Leave can only be requested for active staff profiles';
  end if;

  return new;
end;
$$;

create function public.ensure_no_overlapping_leave()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('pending', 'approved') and exists (
    select 1
    from public.leave_requests as existing
    where existing.employee_id = new.employee_id
      and existing.id is distinct from new.id
      and existing.status in ('pending', 'approved')
      and existing.start_date <= new.end_date
      and existing.end_date >= new.start_date
  ) then
    raise exception
      'This employee already has a pending or approved leave request overlapping those dates';
  end if;

  return new;
end;
$$;

create function public.guard_leave_request_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.created_by := auth.uid();
    end if;
    return new;
  end if;

  if new.created_by is distinct from old.created_by then
    raise exception 'Leave request creator is immutable';
  end if;

  if new.employee_id is distinct from old.employee_id then
    raise exception 'Leave request employee is immutable';
  end if;

  if new.status is distinct from old.status then
    if new.status in ('approved', 'rejected') then
      if not public.can_manage_hr() then
        raise exception 'Only managers and admins can approve or reject leave';
      end if;
      if new.employee_id = auth.uid() then
        raise exception 'You cannot approve or reject your own leave request';
      end if;
      new.reviewed_by := auth.uid();
      new.reviewed_at := now();
    elsif new.status = 'cancelled' then
      if old.status <> 'pending' then
        raise exception 'Only pending leave requests can be cancelled';
      end if;
      new.reviewed_by := null;
      new.reviewed_at := null;
      new.review_note := null;
    elsif new.status = 'pending' then
      if old.status <> 'cancelled' and not public.can_manage_hr() then
        raise exception 'Only managers and admins can reopen leave requests';
      end if;
      new.reviewed_by := null;
      new.reviewed_at := null;
      new.review_note := null;
    end if;
  else
    if old.status in ('approved', 'rejected')
      and not public.can_manage_hr() then
      raise exception 'Decided leave requests can only be changed by managers and admins';
    end if;
    new.reviewed_by := old.reviewed_by;
    new.reviewed_at := old.reviewed_at;
  end if;

  return new;
end;
$$;

create function public.audit_leave_request_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  insert into public.audit_logs (
    actor_id, action, entity_type, entity_id, old_data, new_data
  )
  values (
    auth.uid(),
    'hr.leave.status_changed',
    'leave_request',
    new.id,
    jsonb_build_object('status', old.status),
    jsonb_build_object('status', new.status)
  );

  return new;
end;
$$;

create trigger leave_requests_employee_guard
before insert or update of employee_id on public.leave_requests
for each row
execute function public.ensure_leave_employee_is_staff();

create trigger leave_requests_overlap_guard
before insert or update of employee_id, leave_type_id, start_date, end_date, status
on public.leave_requests
for each row
execute function public.ensure_no_overlapping_leave();

create trigger leave_requests_change_guard
before insert or update on public.leave_requests
for each row
execute function public.guard_leave_request_change();

create trigger leave_requests_set_updated_at
before update on public.leave_requests
for each row
execute function public.set_updated_at();

create trigger leave_types_set_updated_at
before update on public.leave_types
for each row
execute function public.set_updated_at();

create trigger leave_requests_audit_status
before update on public.leave_requests
for each row
execute function public.audit_leave_request_status_change();

create function public.hr_leave_usage(
  target_employee_id uuid default auth.uid(),
  target_year integer default extract(year from current_date)::integer
)
returns table (
  leave_type_id uuid,
  leave_type_name text,
  is_paid boolean,
  entitled_days numeric,
  used_days numeric,
  remaining_days numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if target_employee_id is null
    or not public.is_staff()
    or (
      target_employee_id is distinct from auth.uid()
      and not public.can_manage_hr()
    ) then
    raise exception 'Leave usage is only visible to the employee or HR managers';
  end if;

  return query
  select
    type.id,
    type.name,
    type.is_paid,
    coalesce(type.default_entitlement_days, 0) as entitled_days,
    coalesce(usage.used_days, 0) as used_days,
    coalesce(type.default_entitlement_days, 0) - coalesce(usage.used_days, 0)
      as remaining_days
  from public.leave_types as type
  left join lateral (
    select sum(request.days) as used_days
    from public.leave_requests as request
    where request.employee_id = target_employee_id
      and request.leave_type_id = type.id
      and request.status = 'approved'
      and extract(year from request.start_date) = target_year
  ) as usage on true
  where type.is_active
  order by type.name;
end;
$$;

alter table public.leave_types enable row level security;
alter table public.leave_requests enable row level security;

revoke all on table
  public.leave_types,
  public.leave_requests
  from public, anon, authenticated, service_role;

grant select, insert, update on table public.leave_types to authenticated;
grant select, insert, update on table public.leave_requests to authenticated;

grant all on table
  public.leave_types,
  public.leave_requests
  to service_role;

create policy leave_types_select_staff
  on public.leave_types for select to authenticated
  using ((select public.is_staff()));

create policy leave_types_insert_manager
  on public.leave_types for insert to authenticated
  with check ((select public.can_manage_hr()));

create policy leave_types_update_manager
  on public.leave_types for update to authenticated
  using ((select public.can_manage_hr()))
  with check ((select public.can_manage_hr()));

create policy leave_requests_select_own_or_hr
  on public.leave_requests for select to authenticated
  using (
    (select public.is_staff())
    and (employee_id = (select auth.uid()) or (select public.can_manage_hr()))
  );

create policy leave_requests_insert_own_or_hr
  on public.leave_requests for insert to authenticated
  with check (
    (select public.is_staff())
    and (
      (employee_id = (select auth.uid()) and created_by = (select auth.uid()))
      or (select public.can_manage_hr())
    )
  );

create policy leave_requests_update_own_or_hr
  on public.leave_requests for update to authenticated
  using (
    (select public.is_staff())
    and (employee_id = (select auth.uid()) or (select public.can_manage_hr()))
  )
  with check (
    (select public.is_staff())
    and (employee_id = (select auth.uid()) or (select public.can_manage_hr()))
  );

revoke all on function public.can_manage_hr()
  from public, anon, authenticated, service_role;
grant execute on function public.can_manage_hr() to authenticated;

revoke all on function public.ensure_leave_employee_is_staff()
  from public, anon, authenticated, service_role;
revoke all on function public.ensure_no_overlapping_leave()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_leave_request_change()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_leave_request_status_change()
  from public, anon, authenticated, service_role;
revoke all on function public.hr_leave_usage(uuid, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.hr_leave_usage(uuid, integer) to authenticated;

commit;
