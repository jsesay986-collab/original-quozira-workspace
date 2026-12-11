begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.audit_logs') is null
    or to_regclass('public.client_users') is null
    or to_regclass('public.staff_assignments') is null
    or to_regclass('public.client_staff_details') is null
    or to_regprocedure('public.is_admin()') is null
    or to_regprocedure('public.is_assigned_to_client(uuid)') is null
    or to_regprocedure('public.user_client_ids()') is null then
    raise exception
      'Preflight failed: apply and verify the foundation and client-security migrations first.';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_attribute as attribute
    where attribute.attrelid = 'public.profiles'::regclass
      and attribute.attname in (
        'bio',
        'avatar_path',
        'client_email_visible',
        'client_phone_visible'
      )
      and not attribute.attisdropped
  ) then
    raise exception
      'Preflight failed: profile feature columns already exist; inspect the prior migration state.';
  end if;
end;
$preflight$;

alter table public.profiles
  add column bio text,
  add column avatar_path text,
  add column client_email_visible boolean not null default false,
  add column client_phone_visible boolean not null default false;

alter table public.profiles
  add constraint profiles_bio_max_length_check
  check (bio is null or char_length(bio) <= 500);

alter table public.profiles
  add constraint profiles_avatar_path_format_check
  check (
    avatar_path is null
    or avatar_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$'
  );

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

create function public.read_my_profile()
returns table (
  profile_id uuid,
  email text,
  full_name text,
  "position" text,
  avatar_path text,
  bio text,
  phone text,
  timezone text,
  client_email_visible boolean,
  client_phone_visible boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    profile.id,
    profile.email,
    profile.full_name,
    profile.job_title,
    profile.avatar_path,
    profile.bio,
    profile.phone,
    profile.timezone,
    profile.client_email_visible,
    profile.client_phone_visible
  from public.profiles as profile
  where profile.id = (select auth.uid())
    and profile.status = 'active'::public.profile_status;
$$;

create function public.update_my_profile(
  new_full_name text,
  new_phone text,
  new_bio text,
  new_timezone text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  affected_count integer;
begin
  if actor_id is null then
    raise exception 'An authenticated profile is required';
  end if;

  if new_full_name is not null and length(trim(new_full_name)) > 120 then
    raise exception 'Full name must be 120 characters or fewer';
  end if;

  if new_phone is not null and length(trim(new_phone)) > 50 then
    raise exception 'Phone must be 50 characters or fewer';
  end if;

  if new_bio is not null and char_length(new_bio) > 500 then
    raise exception 'Bio must be 500 characters or fewer';
  end if;

  if new_timezone is null
    or not exists (
      select 1
      from pg_catalog.pg_timezone_names as timezone_name
      where timezone_name.name = new_timezone
    ) then
    raise exception 'Choose a valid time zone';
  end if;

  update public.profiles as profile
  set full_name = nullif(trim(new_full_name), ''),
      phone = nullif(trim(new_phone), ''),
      bio = nullif(trim(new_bio), ''),
      timezone = new_timezone,
      updated_at = now()
  where profile.id = actor_id
    and profile.status = 'active'::public.profile_status;

  get diagnostics affected_count = row_count;
  if affected_count <> 1 then
    raise exception 'An active profile is required to update profile details';
  end if;
end;
$$;

create function public.set_profile_position(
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
  affected_count integer;
begin
  if actor_id is null or not public.is_admin() then
    raise exception 'An AAL2 Administrator is required to set a position';
  end if;

  if ((select auth.jwt()) ->> 'aal') is distinct from 'aal2'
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
  set job_title = nullif(trim(new_position), ''),
      updated_at = now()
  where profile.id = target_profile_id
    and profile.job_title is distinct from nullif(trim(new_position), '');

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
      jsonb_build_object('position', nullif(trim(new_position), ''))
    );
  end if;
end;
$$;

create function public.set_profile_client_contact_visibility(
  target_profile_id uuid,
  show_email boolean,
  show_phone boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  previous_email_visible boolean;
  previous_phone_visible boolean;
  target_role public.app_role;
  affected_count integer;
begin
  if actor_id is null or not public.is_admin() then
    raise exception 'An AAL2 Administrator is required to change client contact visibility';
  end if;

  if ((select auth.jwt()) ->> 'aal') is distinct from 'aal2' then
    raise exception
      'An AAL2 Administrator is required to change client contact visibility';
  end if;

  if show_email is null or show_phone is null then
    raise exception 'Choose whether email and phone may be shown to clients';
  end if;

  select
    profile.client_email_visible,
    profile.client_phone_visible,
    profile.role
  into previous_email_visible, previous_phone_visible, target_role
  from public.profiles as profile
  where profile.id = target_profile_id
  for update;

  if not found then
    raise exception 'The selected profile does not exist';
  end if;

  if target_role not in (
    'super_admin'::public.app_role,
    'admin'::public.app_role,
    'manager'::public.app_role,
    'employee'::public.app_role
  ) then
    raise exception 'Client contact visibility applies only to staff profiles';
  end if;

  update public.profiles as profile
  set client_email_visible = show_email,
      client_phone_visible = show_phone,
      updated_at = now()
  where profile.id = target_profile_id
    and (
      profile.client_email_visible is distinct from show_email
      or profile.client_phone_visible is distinct from show_phone
    );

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
      'profile.client_contact_visibility_changed',
      'profile',
      target_profile_id,
      jsonb_build_object(
        'email_visible_to_clients', previous_email_visible,
        'phone_visible_to_clients', previous_phone_visible
      ),
      jsonb_build_object(
        'email_visible_to_clients', show_email,
        'phone_visible_to_clients', show_phone
      )
    );
  end if;
end;
$$;

create function public.set_profile_avatar_path_by_server(
  target_profile_id uuid,
  actor_profile_id uuid,
  new_avatar_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_avatar_path text;
  actor_status public.profile_status;
begin
  if actor_profile_id is null
    or actor_profile_id <> target_profile_id then
    raise exception 'A user may change only their own profile photo';
  end if;

  if new_avatar_path is not null
    and new_avatar_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$' then
    raise exception 'Profile photo path must be an opaque WebP object name';
  end if;

  select profile.status
  into actor_status
  from public.profiles as profile
  where profile.id = actor_profile_id;

  if not found or actor_status <> 'active'::public.profile_status then
    raise exception 'An active profile is required to change its photo';
  end if;

  select profile.avatar_path
  into previous_avatar_path
  from public.profiles as profile
  where profile.id = target_profile_id
  for update;

  if not found then
    raise exception 'The selected profile does not exist';
  end if;

  if previous_avatar_path is distinct from new_avatar_path then
    update public.profiles as profile
    set avatar_path = new_avatar_path,
        updated_at = now()
    where profile.id = target_profile_id;

    insert into public.audit_logs (
      actor_id,
      action,
      entity_type,
      entity_id,
      old_data,
      new_data
    )
    values (
      actor_profile_id,
      'profile.photo_changed',
      'profile',
      target_profile_id,
      jsonb_build_object('avatar_path', previous_avatar_path),
      jsonb_build_object('avatar_path', new_avatar_path)
    );
  end if;
end;
$$;

create function public.list_assigned_client_user_profiles(target_client_id uuid)
returns table (
  client_id uuid,
  profile_id uuid,
  full_name text,
  email text,
  avatar_path text,
  "position" text,
  bio text,
  phone text,
  timezone text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    membership.client_id,
    profile.id,
    profile.full_name,
    profile.email,
    profile.avatar_path,
    profile.job_title,
    profile.bio,
    profile.phone,
    profile.timezone
  from public.client_users as membership
  join public.profiles as profile
    on profile.id = membership.user_id
  where membership.client_id = target_client_id
    and profile.role = 'client'::public.app_role
    and (
      (
        profile.status = 'active'::public.profile_status
        and (
          public.is_admin()
          or public.is_assigned_to_client(target_client_id)
        )
      )
      or (
        public.is_admin()
        and profile.status in (
          'invited'::public.profile_status,
          'suspended'::public.profile_status
        )
      )
    )
  order by profile.full_name nulls last, profile.email;
$$;

create or replace function public.ensure_staff_assignment_profile_roles()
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

  if tg_op = 'INSERT'
    or new.employee_id is distinct from old.employee_id
    or new.assignment_role is distinct from old.assignment_role then
    if employee_status not in (
      'active'::public.profile_status,
      'invited'::public.profile_status
    ) then
      raise exception 'staff_assignments require an active or invited staff profile';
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

revoke all on function public.read_my_profile()
  from public, anon, authenticated, service_role;
grant execute on function public.read_my_profile()
  to authenticated;

revoke all on function public.update_my_profile(text, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.update_my_profile(text, text, text, text)
  to authenticated;

revoke all on function public.set_profile_position(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.set_profile_position(uuid, text)
  to authenticated;

revoke all on function public.set_profile_client_contact_visibility(uuid, boolean, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.set_profile_client_contact_visibility(uuid, boolean, boolean)
  to authenticated;

revoke all on function public.set_profile_avatar_path_by_server(uuid, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.set_profile_avatar_path_by_server(uuid, uuid, text)
  to service_role;

revoke all on function public.list_assigned_client_user_profiles(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.list_assigned_client_user_profiles(uuid)
  to authenticated;

revoke all on function public.ensure_staff_assignment_profile_roles()
  from public, anon, authenticated, service_role;

commit;
