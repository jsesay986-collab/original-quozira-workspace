begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.audit_logs') is null
    or to_regprocedure('public.set_profile_position(uuid,text)') is null
    or to_regprocedure('public.list_client_assigned_staff()') is null
    or to_regprocedure('public.can_view_profile_avatar(uuid)') is null then
    raise exception
      'Preflight failed: apply and verify both initial profile migrations first.';
  end if;

  if (
    select count(*)
    from pg_catalog.pg_attribute as attribute
    where attribute.attrelid = 'public.profiles'::regclass
      and attribute.attname in (
        'bio',
        'avatar_path',
        'client_email_visible',
        'client_phone_visible'
      )
      and not attribute.attisdropped
  ) <> 4 then
    raise exception
      'Preflight failed: required profile feature columns are missing.';
  end if;
end;
$preflight$;

revoke update on table public.profiles from authenticated;
revoke update (
  id,
  email,
  full_name,
  phone,
  avatar_url,
  bio,
  avatar_path,
  role,
  status,
  job_title,
  timezone,
  client_email_visible,
  client_phone_visible,
  last_seen_at,
  created_at,
  updated_at
)
  on table public.profiles
  from authenticated;
grant update (full_name, phone, bio, timezone)
  on table public.profiles
  to authenticated;

create or replace function public.set_profile_position(
  target_profile_id uuid,
  new_position text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  previous_position text;
  normalized_position text := nullif(trim(new_position), '');
  affected_count integer;
begin
  if actor_id is null
    or not public.is_admin()
    or ((select auth.jwt()) ->> 'aal') is distinct from 'aal2'
    or target_profile_id = actor_id then
    raise exception 'An AAL2 Administrator is required to set a position';
  end if;

  if new_position is not null and length(trim(new_position)) > 120 then
    raise exception 'Position must be 120 characters or fewer';
  end if;

  select profile.job_title
  into previous_position
  from public.profiles as profile
  where profile.id = target_profile_id
  for update;

  if not found then
    raise exception 'The selected profile does not exist';
  end if;

  update public.profiles as profile
  set job_title = normalized_position,
      updated_at = now()
  where profile.id = target_profile_id
    and profile.job_title is distinct from normalized_position;

  get diagnostics affected_count = row_count;
  if affected_count = 1 then
    insert into public.audit_logs (
      actor_id,
      action,
      entity_type,
      entity_id,
      old_data,
      new_data
    )
    values (
      actor_id,
      'profile.position_changed',
      'profile',
      target_profile_id,
      jsonb_build_object('position', previous_position),
      jsonb_build_object('position', normalized_position)
    );
  end if;
end;
$$;

revoke all on function public.set_profile_position(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.set_profile_position(uuid, text)
  to authenticated;

revoke all on function public.can_view_profile_avatar(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.list_client_assigned_staff()
  from public, anon, authenticated, service_role;
drop function public.can_view_profile_avatar(uuid);
drop function public.list_client_assigned_staff();

create function public.list_client_assigned_staff()
returns table (
  client_id uuid,
  profile_id uuid,
  full_name text,
  avatar_path text,
  "position" text
)
language sql
stable
security definer
set search_path = ''
as $$
  with my_clients as (
    select user_client_ids.client_id
    from public.user_client_ids() as user_client_ids(client_id)
  ),
  assigned_profiles as (
    select assignment.client_id, assignment.employee_id as profile_id
    from public.staff_assignments as assignment
    join my_clients
      on my_clients.client_id = assignment.client_id
    where assignment.revoked_at is null

    union

    select staff_details.client_id, staff_details.account_manager_id
    from public.client_staff_details as staff_details
    join my_clients
      on my_clients.client_id = staff_details.client_id
    where staff_details.account_manager_id is not null
  )
  select
    assigned.client_id,
    profile.id,
    profile.full_name,
    profile.avatar_path,
    profile.job_title
  from assigned_profiles as assigned
  join public.profiles as profile
    on profile.id = assigned.profile_id
  where public.current_user_role() = 'client'::public.app_role
    and profile.status = 'active'::public.profile_status
    and profile.role in (
      'super_admin'::public.app_role,
      'admin'::public.app_role,
      'manager'::public.app_role,
      'employee'::public.app_role
    )
  order by assigned.client_id, profile.full_name nulls last, profile.id;
$$;

create function public.list_client_assigned_staff_contact()
returns table (
  client_id uuid,
  profile_id uuid,
  email text,
  phone text
)
language sql
stable
security definer
set search_path = ''
as $$
  with my_clients as (
    select user_client_ids.client_id
    from public.user_client_ids() as user_client_ids(client_id)
  ),
  assigned_profiles as (
    select assignment.client_id, assignment.employee_id as profile_id
    from public.staff_assignments as assignment
    join my_clients
      on my_clients.client_id = assignment.client_id
    where assignment.revoked_at is null

    union

    select staff_details.client_id, staff_details.account_manager_id
    from public.client_staff_details as staff_details
    join my_clients
      on my_clients.client_id = staff_details.client_id
    where staff_details.account_manager_id is not null
  )
  select
    assigned.client_id,
    profile.id,
    case when profile.client_email_visible then profile.email end,
    case when profile.client_phone_visible then profile.phone end
  from assigned_profiles as assigned
  join public.profiles as profile
    on profile.id = assigned.profile_id
  where public.current_user_role() = 'client'::public.app_role
    and profile.status = 'active'::public.profile_status
    and profile.role in (
      'super_admin'::public.app_role,
      'admin'::public.app_role,
      'manager'::public.app_role,
      'employee'::public.app_role
    )
    and (profile.client_email_visible or profile.client_phone_visible)
  order by assigned.client_id, profile.full_name nulls last, profile.id;
$$;

revoke all on function public.list_client_assigned_staff()
  from public, anon, authenticated, service_role;
grant execute on function public.list_client_assigned_staff()
  to authenticated;

revoke all on function public.list_client_assigned_staff_contact()
  from public, anon, authenticated, service_role;
grant execute on function public.list_client_assigned_staff_contact()
  to authenticated;

create function public.can_view_profile_avatar(target_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select auth.uid()) is not null
    and exists (
      select 1
      from public.profiles as target_profile
      where target_profile.id = target_profile_id
        and target_profile.status = 'active'::public.profile_status
        and (
          target_profile.id = (select auth.uid())
          or public.is_admin()
          or exists (
            select 1
            from public.client_users as membership
            where membership.user_id = target_profile.id
              and (
                public.is_admin()
                or public.is_assigned_to_client(membership.client_id)
              )
          )
          or exists (
            select 1
            from public.list_client_assigned_staff() as assigned_staff
            where assigned_staff.profile_id = target_profile.id
          )
        )
    ),
    false
  );
$$;

revoke all on function public.can_view_profile_avatar(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.can_view_profile_avatar(uuid)
  to authenticated;

do $owner_position$
declare
  owner_profile_id uuid;
begin
  select profile.id
  into owner_profile_id
  from public.profiles as profile
  where profile.role = 'super_admin'::public.app_role
    and profile.job_title is null
    and (
      select count(*)
      from public.profiles as other_profile
      where other_profile.role = 'super_admin'::public.app_role
    ) = 1
  for update;

  if found then
    update public.profiles as profile
    set job_title = 'CEO & Founder',
        updated_at = now()
    where profile.id = owner_profile_id;

    insert into public.audit_logs (
      actor_id, action, entity_type, entity_id, old_data, new_data
    )
    values (
      null,
      'profile.position_initialized',
      'profile',
      owner_profile_id,
      jsonb_build_object('position', null),
      jsonb_build_object('position', 'CEO & Founder')
    );
  end if;
end;
$owner_position$;

commit;
