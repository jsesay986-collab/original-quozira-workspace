begin;

do $preflight$
begin
  if to_regclass('public.clients') is null
    or to_regclass('public.profiles') is null
    or to_regclass('public.client_users') is null
    or to_regclass('public.staff_assignments') is null
    or to_regprocedure('public.current_user_role()') is null
    or to_regprocedure('public.is_admin()') is null
    or to_regprocedure('public.is_assigned_to_client(uuid)') is null
    or to_regprocedure('public.user_client_ids()') is null then
    raise exception
      'Preflight failed: apply and verify the foundation and client-security migrations first.';
  end if;

  if to_regclass('public.tickets') is not null
    or to_regclass('public.ticket_comments') is not null
    or to_regclass('public.ticket_status_history') is not null then
    raise exception
      'Preflight failed: support-ticket tables already exist; inspect migration state before proceeding.';
  end if;
end;
$preflight$;

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete restrict,
  created_by uuid not null references public.profiles (id) on delete restrict,
  subject text not null check (length(trim(subject)) between 1 and 200),
  description text not null check (length(trim(description)) between 1 and 8000),
  category text not null check (category in ('billing', 'access', 'technical', 'service', 'other')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'waiting_on_client', 'resolved', 'closed')),
  assigned_to uuid references public.profiles (id) on delete set null,
  due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index tickets_client_created_idx
  on public.tickets (client_id, created_at desc);
create index tickets_status_priority_idx
  on public.tickets (status, priority, created_at desc);
create index tickets_assigned_to_idx
  on public.tickets (assigned_to, status, created_at desc)
  where assigned_to is not null;

create table public.ticket_comments (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets (id) on delete restrict,
  author_id uuid not null references public.profiles (id) on delete restrict,
  body text not null check (length(trim(body)) between 1 and 8000),
  is_internal boolean not null default false,
  created_at timestamptz not null default now()
);

create index ticket_comments_ticket_created_idx
  on public.ticket_comments (ticket_id, created_at, id);

create table public.ticket_status_history (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets (id) on delete restrict,
  changed_by uuid references public.profiles (id) on delete set null,
  old_status text check (old_status is null or old_status in ('open', 'in_progress', 'waiting_on_client', 'resolved', 'closed')),
  new_status text not null check (new_status in ('open', 'in_progress', 'waiting_on_client', 'resolved', 'closed')),
  created_at timestamptz not null default now()
);

create index ticket_status_history_ticket_created_idx
  on public.ticket_status_history (ticket_id, created_at, id);

create function public.ensure_ticket_assignee_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assigned_to is null then
    return new;
  end if;

  if not exists (
    select 1
    from public.profiles as profile
    join public.staff_assignments as assignment
      on assignment.employee_id = profile.id
    where profile.id = new.assigned_to
      and profile.status = 'active'::public.profile_status
      and profile.role in ('manager'::public.app_role, 'employee'::public.app_role)
      and assignment.client_id = new.client_id
      and assignment.revoked_at is null
      and assignment.assignment_role = profile.role::text
  ) then
    raise exception 'Ticket assignees must be active staff assigned to the ticket client';
  end if;

  return new;
end;
$$;

create trigger tickets_assignee_assignment_guard
before insert or update of client_id, assigned_to on public.tickets
for each row
execute function public.ensure_ticket_assignee_assignment();

create function public.record_ticket_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.ticket_status_history (ticket_id, changed_by, old_status, new_status)
    values (new.id, auth.uid(), null, new.status);
  elsif new.status is distinct from old.status then
    insert into public.ticket_status_history (ticket_id, changed_by, old_status, new_status)
    values (new.id, auth.uid(), old.status, new.status);
  end if;

  return new;
end;
$$;

create trigger tickets_status_history
after insert or update of status on public.tickets
for each row
execute function public.record_ticket_status_change();

create function public.prevent_ticket_history_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Ticket status history is append-only';
end;
$$;

create trigger ticket_status_history_append_only
before update or delete on public.ticket_status_history
for each row
execute function public.prevent_ticket_history_mutation();

create trigger tickets_set_updated_at
before update on public.tickets
for each row
execute function public.set_updated_at();

alter table public.tickets enable row level security;
alter table public.ticket_comments enable row level security;
alter table public.ticket_status_history enable row level security;

revoke all on table public.tickets, public.ticket_comments, public.ticket_status_history
  from public, anon, authenticated, service_role;
grant select, insert on table public.tickets to authenticated;
grant update (status, priority, assigned_to, due_at) on table public.tickets to authenticated;
grant select, insert on table public.ticket_comments to authenticated;
grant select on table public.ticket_status_history to authenticated;

revoke all on function public.ensure_ticket_assignee_assignment()
  from public, anon, authenticated, service_role;
revoke all on function public.record_ticket_status_change()
  from public, anon, authenticated, service_role;
revoke all on function public.prevent_ticket_history_mutation()
  from public, anon, authenticated, service_role;

create policy tickets_select_authorized
  on public.tickets
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (
      (select public.current_user_role()) in ('manager'::public.app_role, 'employee'::public.app_role)
      and (select public.is_assigned_to_client(client_id))
    )
    or client_id in (select public.user_client_ids())
  );

create policy tickets_insert_client
  on public.tickets
  for insert
  to authenticated
  with check (
    (select public.current_user_role()) = 'client'::public.app_role
    and client_id in (select public.user_client_ids())
    and created_by = (select auth.uid())
    and status = 'open'
    and assigned_to is null
    and due_at is null
  );

create policy tickets_update_staff
  on public.tickets
  for update
  to authenticated
  using (
    (select public.is_admin())
    or (
      (select public.current_user_role()) = 'manager'::public.app_role
      and (select public.is_assigned_to_client(client_id))
    )
    or (
      (select public.current_user_role()) = 'employee'::public.app_role
      and assigned_to = (select auth.uid())
      and (select public.is_assigned_to_client(client_id))
    )
  )
  with check (
    (select public.is_admin())
    or (
      (select public.current_user_role()) = 'manager'::public.app_role
      and (select public.is_assigned_to_client(client_id))
    )
    or (
      (select public.current_user_role()) = 'employee'::public.app_role
      and assigned_to = (select auth.uid())
      and (select public.is_assigned_to_client(client_id))
    )
  );

create policy ticket_comments_select_authorized
  on public.ticket_comments
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.tickets as ticket
      where ticket.id = ticket_id
        and (
          (not is_internal and ticket.client_id in (select public.user_client_ids()))
          or (select public.is_admin())
          or (
            (select public.current_user_role()) in ('manager'::public.app_role, 'employee'::public.app_role)
            and (select public.is_assigned_to_client(ticket.client_id))
          )
        )
    )
  );

create policy ticket_comments_insert_authorized
  on public.ticket_comments
  for insert
  to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1
      from public.tickets as ticket
      where ticket.id = ticket_id
        and (
          (
            (select public.current_user_role()) = 'client'::public.app_role
            and ticket.client_id in (select public.user_client_ids())
            and not is_internal
          )
          or (select public.is_admin())
          or (
            (select public.current_user_role()) in ('manager'::public.app_role, 'employee'::public.app_role)
            and (select public.is_assigned_to_client(ticket.client_id))
          )
        )
    )
  );

create policy ticket_status_history_select_authorized
  on public.ticket_status_history
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.tickets as ticket
      where ticket.id = ticket_id
        and (
          (select public.is_admin())
          or (
            (select public.current_user_role()) in ('manager'::public.app_role, 'employee'::public.app_role)
            and (select public.is_assigned_to_client(ticket.client_id))
          )
          or ticket.client_id in (select public.user_client_ids())
        )
    )
  );

commit;
