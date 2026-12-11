begin;

create function public.user_client_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select client_user.client_id
  from public.client_users as client_user
  join public.profiles as profile
    on profile.id = client_user.user_id
  where client_user.user_id = (select auth.uid())
    and profile.role = 'client'::public.app_role
    and profile.status = 'active'::public.profile_status;
$$;

create function public.is_assigned_to_client(target_client_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      public.current_user_role() in (
        'manager'::public.app_role,
        'employee'::public.app_role
      )
      and exists (
        select 1
        from public.staff_assignments as assignment
        join public.profiles as profile
          on profile.id = assignment.employee_id
        where assignment.client_id = target_client_id
          and assignment.employee_id = (select auth.uid())
          and assignment.revoked_at is null
          and profile.status = 'active'::public.profile_status
          and profile.role::text = assignment.assignment_role
      )
    )
    or (
      public.current_user_role() = 'manager'::public.app_role
      and exists (
        select 1
        from public.client_staff_details as staff_details
        where staff_details.client_id = target_client_id
          and staff_details.account_manager_id = (select auth.uid())
      )
    ),
    false
  );
$$;

create function public.ensure_client_user_profile_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  linked_role public.app_role;
  linked_status public.profile_status;
begin
  select profile.role, profile.status
  into linked_role, linked_status
  from public.profiles as profile
  where profile.id = new.user_id;

  if not found
    or linked_role <> 'client'::public.app_role
    or linked_status = 'suspended'::public.profile_status then
    raise exception 'client_users must reference an invited or active client profile';
  end if;

  return new;
end;
$$;

create trigger client_users_profile_role_guard
before insert or update of client_id, user_id on public.client_users
for each row
execute function public.ensure_client_user_profile_role();

create function public.ensure_staff_assignment_profile_roles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  employee_role public.app_role;
  employee_status public.profile_status;
  actor_role public.app_role;
  actor_status public.profile_status;
begin
  select profile.role, profile.status
  into employee_role, employee_status
  from public.profiles as profile
  where profile.id = new.employee_id;

  if not found
    or employee_role::text <> new.assignment_role then
    raise exception 'staff_assignments must match the employee profile role';
  end if;

  if tg_op = 'INSERT' then
    if employee_status <> 'active'::public.profile_status then
      raise exception 'staff_assignments require an active staff profile';
    end if;
  elsif new.employee_id is distinct from old.employee_id
    or new.assignment_role is distinct from old.assignment_role then
    if employee_status <> 'active'::public.profile_status then
      raise exception 'staff_assignments require an active staff profile';
    end if;
  end if;

  if tg_op = 'INSERT'
    or new.assigned_by is distinct from old.assigned_by then
    select profile.role, profile.status
    into actor_role, actor_status
    from public.profiles as profile
    where profile.id = new.assigned_by;

    if not found
      or actor_role not in (
        'super_admin'::public.app_role,
        'admin'::public.app_role
      )
      or actor_status <> 'active'::public.profile_status then
      raise exception 'assigned_by must reference an active administrator profile';
    end if;
  end if;

  return new;
end;
$$;

create trigger staff_assignments_profile_role_guard
before insert or update of employee_id, assignment_role, assigned_by
on public.staff_assignments
for each row
execute function public.ensure_staff_assignment_profile_roles();

create function public.ensure_client_staff_manager_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  manager_role public.app_role;
  manager_status public.profile_status;
begin
  if new.account_manager_id is null then
    return new;
  end if;

  select profile.role, profile.status
  into manager_role, manager_status
  from public.profiles as profile
  where profile.id = new.account_manager_id;

  if not found
    or manager_role <> 'manager'::public.app_role
    or manager_status <> 'active'::public.profile_status then
    raise exception 'account_manager_id must reference an active manager profile';
  end if;

  return new;
end;
$$;

create trigger client_staff_details_manager_role_guard
before insert or update of account_manager_id
on public.client_staff_details
for each row
execute function public.ensure_client_staff_manager_role();

create function public.prevent_profile_role_change_with_client_links()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role is distinct from old.role then
    if exists (
      select 1
      from public.client_users as client_user
      where client_user.user_id = old.id
    ) then
      raise exception 'A linked client profile must be unlinked before its role can change';
    end if;

    if exists (
      select 1
      from public.staff_assignments as assignment
      where assignment.employee_id = old.id
        and assignment.revoked_at is null
    ) then
      raise exception 'Active staff assignments must be revoked before the profile role can change';
    end if;

    if exists (
      select 1
      from public.client_staff_details as staff_details
      where staff_details.account_manager_id = old.id
    ) then
      raise exception 'A profile assigned as account manager must be reassigned before its role can change';
    end if;
  end if;

  return new;
end;
$$;

create trigger profiles_protect_client_relationship_roles
before update of role on public.profiles
for each row
execute function public.prevent_profile_role_change_with_client_links();

revoke all on function public.user_client_ids()
  from public, anon, service_role;
revoke all on function public.is_assigned_to_client(uuid)
  from public, anon, service_role;
grant execute on function public.user_client_ids()
  to authenticated;
grant execute on function public.is_assigned_to_client(uuid)
  to authenticated;

revoke all on function public.ensure_client_user_profile_role()
  from public, anon, authenticated, service_role;
revoke all on function public.ensure_staff_assignment_profile_roles()
  from public, anon, authenticated, service_role;
revoke all on function public.ensure_client_staff_manager_role()
  from public, anon, authenticated, service_role;
revoke all on function public.prevent_profile_role_change_with_client_links()
  from public, anon, authenticated, service_role;

revoke all on table public.clients
  from public, anon, authenticated, service_role;
revoke all on table public.client_staff_details
  from public, anon, authenticated, service_role;
revoke all on table public.client_users
  from public, anon, authenticated, service_role;
revoke all on table public.staff_assignments
  from public, anon, authenticated, service_role;

grant select, insert, update on table public.clients to authenticated;
grant select, update on table public.client_staff_details to authenticated;
grant select, insert, update on table public.client_users to authenticated;
grant select, insert, update on table public.staff_assignments to authenticated;

-- These are the only new direct service_role table privileges; they persist on
-- every database where this migration is applied. Normal app changes use RLS.
-- Needed by the guarded local-only seeder to create fake company rows.
grant insert on table public.clients to service_role;
-- Needed by that seeder to link its fake users; the role guard still applies.
grant insert on table public.client_users to service_role;

create policy clients_select_authorized
  on public.clients
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (select public.is_assigned_to_client(id))
    or id in (select public.user_client_ids())
  );

create policy clients_insert_admin
  on public.clients
  for insert
  to authenticated
  with check ((select public.is_admin()));

create policy clients_update_admin_or_assigned_manager
  on public.clients
  for update
  to authenticated
  using (
    (select public.is_admin())
    or (
      (select public.current_user_role()) = 'manager'::public.app_role
      and (select public.is_assigned_to_client(id))
    )
  )
  with check (
    (select public.is_admin())
    or (
      (select public.current_user_role()) = 'manager'::public.app_role
      and (select public.is_assigned_to_client(id))
    )
  );

create policy client_staff_details_select_staff
  on public.client_staff_details
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (select public.is_assigned_to_client(client_id))
  );

create policy client_staff_details_update_admin
  on public.client_staff_details
  for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy client_users_select_admin_or_self
  on public.client_users
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (
      user_id = (select auth.uid())
      and (select public.current_user_role()) = 'client'::public.app_role
    )
  );

create policy client_users_insert_admin
  on public.client_users
  for insert
  to authenticated
  with check ((select public.is_admin()));

create policy client_users_update_admin
  on public.client_users
  for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy staff_assignments_select_admin_or_assignee
  on public.staff_assignments
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (
      employee_id = (select auth.uid())
      and (select public.current_user_role()) in (
        'manager'::public.app_role,
        'employee'::public.app_role
      )
    )
  );

create policy staff_assignments_insert_admin
  on public.staff_assignments
  for insert
  to authenticated
  with check ((select public.is_admin()));

create policy staff_assignments_update_admin
  on public.staff_assignments
  for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

commit;
