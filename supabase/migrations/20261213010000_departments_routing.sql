begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.clients') is null
    or to_regclass('public.tickets') is null
    or to_regprocedure('public.current_user_role()') is null
    or to_regprocedure('public.is_admin()') is null
    or to_regprocedure('public.user_client_ids()') is null then
    raise exception 'Preflight failed: apply foundation, client and ticket migrations first.';
  end if;

  if to_regclass('public.departments') is not null
    or to_regclass('public.department_members') is not null
    or to_regclass('public.department_transfers') is not null
    or to_regclass('public.department_canned_replies') is not null then
    raise exception 'Preflight failed: department objects already exist; inspect migration state.';
  end if;
end;
$preflight$;

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  address text not null check (length(btrim(address)) between 3 and 255),
  audience text not null check (audience in ('client_facing', 'internal', 'public')),
  is_restricted boolean not null default true,
  description text,
  active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index departments_address_lower_uidx
  on public.departments (lower(address));
create unique index departments_name_lower_uidx
  on public.departments (lower(name));

create table public.department_members (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments (id) on delete restrict,
  user_id uuid not null references public.profiles (id) on delete restrict,
  member_role text not null default 'member' check (member_role in ('lead', 'member')),
  granted_by uuid references public.profiles (id) on delete set null,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references public.profiles (id) on delete set null,
  unique (department_id, user_id)
);

create table public.department_canned_replies (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments (id) on delete restrict,
  title text not null check (length(btrim(title)) between 1 and 120),
  body text not null check (length(btrim(body)) between 1 and 8000),
  created_by uuid references public.profiles (id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.department_transfers (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets (id) on delete restrict,
  from_department_id uuid references public.departments (id) on delete restrict,
  to_department_id uuid not null references public.departments (id) on delete restrict,
  note text not null check (length(btrim(note)) between 1 and 2000),
  transferred_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.tickets
  add column department_id uuid references public.departments (id) on delete restrict,
  add column escalated_to_department_id uuid references public.departments (id) on delete set null,
  add column privacy_request_status text,
  add column privacy_due_at timestamptz;

create function public.has_department_access(target_department_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.department_members as membership
    join public.departments as department
      on department.id = membership.department_id
    where membership.department_id = target_department_id
      and membership.user_id = (select auth.uid())
      and membership.revoked_at is null
      and department.active
  )
  or (
    ((select auth.jwt()) ->> 'aal') = 'aal2'
    and public.is_admin()
    and exists (
      select 1 from public.departments
      where id = target_department_id
        and active
        and not is_restricted
    )
  );
$$;

create function public.can_manage_department(target_department_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    ((select auth.jwt()) ->> 'aal') = 'aal2'
    and public.is_admin()
    and (
      public.current_user_role() = 'super_admin'::public.app_role
      or exists (
        select 1 from public.departments
        where id = target_department_id
          and not is_restricted
      )
    );
$$;

create function public.audit_department_transfer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_logs (
    actor_id, action, entity_type, entity_id,
    old_data, new_data
  )
  values (
    auth.uid(),
    'department_ticket.transferred',
    'department_transfer',
    new.id,
    jsonb_build_object('department_id', new.from_department_id),
    jsonb_build_object(
      'ticket_id', new.ticket_id,
      'department_id', new.to_department_id
    )
  );
  return new;
end;
$$;

create trigger department_transfer_audit
after insert on public.department_transfers
for each row execute function public.audit_department_transfer();

create trigger departments_set_updated_at
before update on public.departments
for each row execute function public.set_updated_at();

create trigger department_canned_replies_set_updated_at
before update on public.department_canned_replies
for each row execute function public.set_updated_at();

create function public.create_starter_departments()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted_count integer;
begin
  if ((select auth.jwt()) ->> 'aal') is distinct from 'aal2'
    or public.current_user_role() is distinct from 'super_admin'::public.app_role then
    raise exception 'Only an AAL2 Super Administrator can create starter departments';
  end if;

  insert into public.departments (
    name, address, audience, is_restricted, description, active, created_by
  )
  select starter.name, starter.address, starter.audience, starter.is_restricted,
         starter.description, true, auth.uid()
  from (
    values
      ('Customer Support', 'support@quozira.com', 'client_facing', false, null),
      ('Customer Service', 'customerservice@quozira.com', 'client_facing', false, null),
      ('Customer Relations and complaints', 'complaints@quozira.com', 'client_facing', false, null),
      ('Client Relations', 'clients@quozira.com', 'client_facing', false, null),
      ('Billing', 'billing@quozira.com', 'client_facing', false, null),
      ('Invoicing', 'invoices@quozira.com', 'client_facing', false, null),
      ('Accounts', 'accounts@quozira.com', 'client_facing', false, null),
      ('Quality Assurance', 'quality@quozira.com', 'client_facing', false, null),
      ('Data Protection', 'privacy@quozira.com', 'client_facing', true, null),
      ('Security', 'security@quozira.com', 'client_facing', true, null),
      ('Sales', 'sales@quozira.com', 'client_facing', false, null),
      ('Business Development', 'business@quozira.com', 'client_facing', false, null),
      ('Contact Team', 'contact@quozira.com', 'client_facing', false, null),
      ('Office of the President', 'president@quozira.com', 'internal', true, null),
      ('Chief Executive Office', 'ceo@quozira.com', 'internal', true, null),
      ('Board of Directors', 'board@quozira.com', 'internal', true, null),
      ('Corporate Secretariat', 'secretary@quozira.com', 'internal', true, null),
      ('Legal', 'legal@quozira.com', 'internal', true, null),
      ('Corporate Affairs', 'corporate@quozira.com', 'internal', false, null),
      ('Human Resources', 'hr@quozira.com', 'internal', true, null),
      ('Finance', 'finance@quozira.com', 'internal', true, null),
      ('Accounting', 'accounting@quozira.com', 'internal', true, null),
      ('IT Support', 'it@quozira.com', 'internal', false, null),
      ('Procurement', 'procurement@quozira.com', 'internal', false, null),
      ('Operations', 'operations@quozira.com', 'internal', false, null),
      ('Marketing', 'marketing@quozira.com', 'internal', false, null),
      ('Careers', 'careers@quozira.com', 'public', false, null),
      ('Recruitment', 'recruitment@quozira.com', 'public', false, null),
      ('Press Office', 'press@quozira.com', 'public', false, null),
      ('Partnerships', 'partnerships@quozira.com', 'public', false, null),
      ('Vendor Relations', 'vendors@quozira.com', 'public', false, null),
      ('Contracts and Tenders', 'tenders@quozira.com', 'public', false, null),
      ('Info', 'info@quozira.com', 'public', false, null)
  ) as starter(name, address, audience, is_restricted, description)
  where not exists (
    select 1
    from public.departments as department
    where lower(department.name) = lower(starter.name)
  );

  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

alter table public.departments enable row level security;
alter table public.department_members enable row level security;
alter table public.department_canned_replies enable row level security;
alter table public.department_transfers enable row level security;

revoke all on table
  public.departments,
  public.department_members,
  public.department_canned_replies,
  public.department_transfers
  from public, anon, authenticated, service_role;

grant select on public.departments to authenticated;
grant select, insert, update on public.department_members to authenticated;
grant select, insert, update on public.department_canned_replies to authenticated;
grant select, insert on public.department_transfers to authenticated;
grant all on table
  public.departments,
  public.department_members,
  public.department_canned_replies,
  public.department_transfers
  to service_role;

create policy departments_select_staff
  on public.departments for select to authenticated
  using (
    ((select auth.jwt()) ->> 'aal') = 'aal2'
    and (
      (select public.has_department_access(id))
      or (
        (select public.is_admin())
        and audience in ('client_facing', 'internal')
        and not is_restricted
      )
    )
  );

create policy departments_manage_super_admin
  on public.departments for all to authenticated
  using (
    ((select auth.jwt()) ->> 'aal') = 'aal2'
    and public.current_user_role() = 'super_admin'::public.app_role
  )
  with check (
    ((select auth.jwt()) ->> 'aal') = 'aal2'
    and public.current_user_role() = 'super_admin'::public.app_role
  );

create policy department_members_staff_manage
  on public.department_members for all to authenticated
  using ((select public.can_manage_department(department_id)))
  with check ((select public.can_manage_department(department_id)));

create policy department_members_no_broad_select
  on public.department_members for select to authenticated
  using (
    ((select auth.jwt()) ->> 'aal') = 'aal2'
    and (
      user_id = (select auth.uid())
      or (select public.has_department_access(department_id))
    )
  );

create policy canned_replies_member
  on public.department_canned_replies for all to authenticated
  using ((select public.has_department_access(department_id)))
  with check ((select public.has_department_access(department_id)));

create policy department_transfers_member
  on public.department_transfers for all to authenticated
  using (
    (select public.has_department_access(from_department_id))
    or (select public.has_department_access(to_department_id))
  )
  with check (
    (select public.has_department_access(from_department_id))
    and (select public.has_department_access(to_department_id))
  );

revoke all on function public.has_department_access(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.has_department_access(uuid) to authenticated;

revoke all on function public.can_manage_department(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.can_manage_department(uuid) to authenticated;

revoke all on function public.audit_department_transfer()
  from public, anon, authenticated, service_role;

revoke all on function public.create_starter_departments()
  from public, anon, authenticated, service_role;
grant execute on function public.create_starter_departments() to authenticated;

commit;
