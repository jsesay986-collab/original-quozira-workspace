begin;

alter table public.projects
  add column client_visible boolean not null default false;

drop policy projects_select_authorized on public.projects;
create policy projects_select_authorized
  on public.projects
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (select public.is_assigned_to_client(client_id))
    or (
      client_visible
      and client_id in (select public.user_client_ids())
    )
  );

create or replace function public.start_staff_attendance()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  session_id uuid;
begin
  if actor_id is null or not exists (
    select 1
    from public.profiles as profile
    where profile.id = actor_id
      and profile.status = 'active'::public.profile_status
      and profile.role in (
        'manager'::public.app_role,
        'employee'::public.app_role
      )
  ) or ((select auth.jwt()) ->> 'aal') is distinct from 'aal2' then
    raise exception 'Active manager or employee access is required to start attendance';
  end if;

  insert into public.staff_attendance_sessions (employee_id)
  values (actor_id)
  returning id into session_id;

  return session_id;
end;
$$;

create or replace function public.end_staff_attendance(target_session_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  ended_at_value timestamptz;
begin
  if actor_id is null or not exists (
    select 1
    from public.profiles as profile
    where profile.id = actor_id
      and profile.status = 'active'::public.profile_status
      and profile.role in (
        'manager'::public.app_role,
        'employee'::public.app_role
      )
  ) or ((select auth.jwt()) ->> 'aal') is distinct from 'aal2' then
    raise exception 'Active manager or employee access is required to end attendance';
  end if;

  if exists (
    select 1
    from public.staff_work_timers as timer
    where timer.employee_id = actor_id
  ) then
    raise exception 'Stop the billable work timer before going offline';
  end if;

  update public.staff_attendance_sessions
     set clocked_out_at = clock_timestamp()
   where id = target_session_id
     and employee_id = actor_id
     and clocked_out_at is null
   returning clocked_out_at into ended_at_value;

  if ended_at_value is null then
    raise exception 'The active attendance session could not be found';
  end if;

  return ended_at_value;
end;
$$;

revoke all on function public.start_staff_attendance()
  from public, anon, service_role;
grant execute on function public.start_staff_attendance()
  to authenticated;
revoke all on function public.end_staff_attendance(uuid)
  from public, anon, service_role;
grant execute on function public.end_staff_attendance(uuid)
  to authenticated;

revoke all on function public.validate_client_document_scope()
  from public, anon, authenticated, service_role;

create or replace function public.offboard_staff_member(target_profile_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  previous_status public.profile_status;
  affected_client_count integer;
  revoked_assignment_count integer;
begin
  if actor_id is null
    or ((select auth.jwt()) ->> 'aal') is distinct from 'aal2'
    or not exists (
      select 1
      from public.profiles as actor
      where actor.id = actor_id
        and actor.role = 'super_admin'::public.app_role
        and actor.status = 'active'::public.profile_status
    ) then
    raise exception 'Active AAL2 Super Administrator access is required';
  end if;
  if target_profile_id = actor_id then
    raise exception 'You cannot offboard your own account';
  end if;

  select profile.status
    into previous_status
    from public.profiles as profile
   where profile.id = target_profile_id
     and profile.role in (
       'admin'::public.app_role,
       'manager'::public.app_role,
       'employee'::public.app_role,
       'accountant'::public.app_role
     )
   for update;
  if not found or previous_status <> 'active'::public.profile_status then
    raise exception 'Only an active staff profile can be offboarded';
  end if;

  select count(distinct assignment.client_id)
    into affected_client_count
    from public.staff_assignments as assignment
   where assignment.employee_id = target_profile_id
     and assignment.revoked_at is null;

  update public.staff_assignments
     set revoked_at = now()
   where employee_id = target_profile_id
     and revoked_at is null;
  get diagnostics revoked_assignment_count = row_count;

  update public.profiles
     set status = 'suspended'::public.profile_status
   where id = target_profile_id;

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    old_data,
    new_data
  ) values (
    actor_id,
    'staff.offboarded',
    'staff_profile',
    target_profile_id,
    jsonb_build_object('status', previous_status),
    jsonb_build_object(
      'status', 'suspended',
      'affected_client_count', affected_client_count,
      'assignment_count', revoked_assignment_count
    )
  );

  return revoked_assignment_count;
end;
$$;

revoke all on function public.offboard_staff_member(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.offboard_staff_member(uuid)
  to authenticated;

commit;
