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

  if to_regclass('public.approval_requests') is not null
    or to_regclass('public.approval_rules') is not null then
    raise exception
      'Preflight failed: approval engine objects already exist; inspect migration state.';
  end if;
end;
$preflight$;

create table public.approval_rules (
  id uuid primary key default gen_random_uuid(),
  name text not null
    check (length(trim(name)) between 1 and 160),
  entity_type text not null
    check (length(trim(entity_type)) between 1 and 60),
  min_amount numeric(14, 2)
    check (min_amount is null or min_amount >= 0),
  max_amount numeric(14, 2)
    check (max_amount is null or max_amount >= 0),
  approver_role text not null default 'manager'
    check (approver_role in ('admin', 'manager')),
  priority integer not null default 100 check (priority >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    min_amount is null
    or max_amount is null
    or min_amount <= max_amount
  )
);

create index approval_rules_lookup_idx
  on public.approval_rules (entity_type, is_active, priority);

create table public.approval_requests (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null
    check (length(trim(entity_type)) between 1 and 60),
  entity_id uuid not null,
  title text not null
    check (length(trim(title)) between 1 and 300),
  amount numeric(14, 2)
    check (amount is null or amount >= 0),
  currency text not null default 'USD'
    check (currency ~ '^[A-Z]{3}$'),
  requested_by uuid not null
    references public.profiles (id) on delete restrict,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  decided_by uuid
    references public.profiles (id) on delete restrict,
  decided_at timestamptz,
  decision_note text
    check (decision_note is null or length(decision_note) <= 2000),
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    status in ('pending', 'cancelled')
    or (decided_by is not null and decided_at is not null)
  )
);

create unique index approval_requests_one_pending_uidx
  on public.approval_requests (entity_type, entity_id)
  where status = 'pending';
create index approval_requests_status_idx
  on public.approval_requests (status, created_at desc);
create index approval_requests_requester_idx
  on public.approval_requests (requested_by, created_at desc);
create index approval_requests_entity_idx
  on public.approval_requests (entity_type, entity_id);

create function public.can_manage_approvals()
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

create function public.ensure_approval_requester_is_staff()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requester_role public.app_role;
  requester_status public.profile_status;
begin
  select profile.role, profile.status
  into requester_role, requester_status
  from public.profiles as profile
  where profile.id = new.requested_by;

  if not found
    or requester_role not in (
      'super_admin'::public.app_role,
      'admin'::public.app_role,
      'manager'::public.app_role,
      'employee'::public.app_role,
      'accountant'::public.app_role
    )
    or requester_status <> 'active'::public.profile_status then
    raise exception 'Approval requests can only be raised for active staff profiles';
  end if;

  return new;
end;
$$;

create function public.guard_approval_request_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.created_by := auth.uid();
      if new.requested_by is null then
        new.requested_by := auth.uid();
      end if;
    end if;
    return new;
  end if;

  if new.created_by is distinct from old.created_by
    or new.requested_by is distinct from old.requested_by
    or new.entity_type is distinct from old.entity_type
    or new.entity_id is distinct from old.entity_id then
    raise exception 'Approval request origin is immutable';
  end if;

  if new.status is distinct from old.status then
    if new.status in ('approved', 'rejected') then
      if not public.can_manage_approvals() then
        raise exception 'Only managers and admins can decide approval requests';
      end if;
      if new.requested_by = auth.uid() then
        raise exception 'You cannot decide your own approval request';
      end if;
      new.decided_by := auth.uid();
      new.decided_at := now();
    elsif new.status = 'cancelled' then
      if old.status <> 'pending' then
        raise exception 'Only pending approval requests can be cancelled';
      end if;
      if new.requested_by is distinct from auth.uid()
        and not public.can_manage_approvals() then
        raise exception 'Only the requester or an approver can cancel';
      end if;
      new.decided_by := null;
      new.decided_at := null;
      new.decision_note := null;
    elsif new.status = 'pending' then
      if old.status <> 'cancelled' and not public.can_manage_approvals() then
        raise exception 'Only managers and admins can reopen approval requests';
      end if;
      new.decided_by := null;
      new.decided_at := null;
      new.decision_note := null;
    end if;
  else
    if old.status in ('approved', 'rejected') then
      raise exception 'Decided approval requests cannot be edited';
    end if;
    new.decided_by := old.decided_by;
    new.decided_at := old.decided_at;
  end if;

  return new;
end;
$$;

create function public.audit_approval_request_change()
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
    'approvals.request.status_changed',
    'approval_request',
    new.id,
    jsonb_build_object('status', old.status),
    jsonb_build_object(
      'status', new.status,
      'subject_entity_type', new.entity_type,
      'subject_entity_id', new.entity_id
    )
  );

  return new;
end;
$$;

create function public.find_approval_rule(
  target_entity_type text,
  target_amount numeric default null
)
returns table (
  rule_id uuid,
  approver_role text,
  rule_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then
    raise exception 'Approval rules are only visible to staff';
  end if;

  return query
  select rule.id, rule.approver_role, rule.name
  from public.approval_rules as rule
  where rule.is_active
    and rule.entity_type = target_entity_type
    and (rule.min_amount is null or target_amount is null or target_amount >= rule.min_amount)
    and (rule.max_amount is null or target_amount is null or target_amount <= rule.max_amount)
  order by rule.priority
  limit 1;
end;
$$;

create trigger approval_requests_requester_guard
before insert or update of requested_by on public.approval_requests
for each row
execute function public.ensure_approval_requester_is_staff();

create trigger approval_requests_change_guard
before insert or update on public.approval_requests
for each row
execute function public.guard_approval_request_change();

create trigger approval_requests_set_updated_at
before update on public.approval_requests
for each row
execute function public.set_updated_at();

create trigger approval_rules_set_updated_at
before update on public.approval_rules
for each row
execute function public.set_updated_at();

create trigger approval_requests_audit_status
before update on public.approval_requests
for each row
execute function public.audit_approval_request_change();

alter table public.approval_rules enable row level security;
alter table public.approval_requests enable row level security;

revoke all on table
  public.approval_rules,
  public.approval_requests
  from public, anon, authenticated, service_role;

grant select, insert, update on table public.approval_rules to authenticated;
grant select, insert, update on table public.approval_requests to authenticated;

grant all on table
  public.approval_rules,
  public.approval_requests
  to service_role;

create policy approval_rules_select_staff
  on public.approval_rules for select to authenticated
  using ((select public.is_staff()));

create policy approval_rules_insert_admin
  on public.approval_rules for insert to authenticated
  with check ((select public.is_admin()));

create policy approval_rules_update_admin
  on public.approval_rules for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy approval_requests_select_staff
  on public.approval_requests for select to authenticated
  using (
    (select public.is_staff())
    and (
      requested_by = (select auth.uid())
      or (select public.can_manage_approvals())
    )
  );

create policy approval_requests_insert_staff
  on public.approval_requests for insert to authenticated
  with check (
    (select public.is_staff())
    and requested_by = (select auth.uid())
    and created_by = (select auth.uid())
  );

create policy approval_requests_update_requester_or_approver
  on public.approval_requests for update to authenticated
  using (
    (select public.is_staff())
    and (
      requested_by = (select auth.uid())
      or (select public.can_manage_approvals())
    )
  )
  with check (
    (select public.is_staff())
    and (
      requested_by = (select auth.uid())
      or (select public.can_manage_approvals())
    )
  );

revoke all on function public.can_manage_approvals()
  from public, anon, authenticated, service_role;
grant execute on function public.can_manage_approvals() to authenticated;

revoke all on function public.ensure_approval_requester_is_staff()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_approval_request_change()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_approval_request_change()
  from public, anon, authenticated, service_role;
revoke all on function public.find_approval_rule(text, numeric)
  from public, anon, authenticated, service_role;
grant execute on function public.find_approval_rule(text, numeric) to authenticated;

commit;
