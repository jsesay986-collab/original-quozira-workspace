begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.audit_logs') is null
    or to_regclass('storage.buckets') is null
    or to_regprocedure('public.set_profile_avatar_path_by_server(uuid,uuid,text)') is null then
    raise exception
      'Preflight failed: apply and verify profile access and photo migrations first.';
  end if;

  if to_regclass('public.profile_photo_cleanup') is not null then
    raise exception
      'Preflight failed: profile_photo_cleanup already exists; inspect the prior migration state.';
  end if;

  if not exists (
    select 1
    from storage.buckets as bucket
    where bucket.id = 'quozira-profile-photos'
      and not bucket.public
      and bucket.file_size_limit = 2097152
      and bucket.allowed_mime_types =
        array['image/jpeg', 'image/png', 'image/webp']::text[]
  ) then
    raise exception
      'Preflight failed: the profile photo bucket is missing or has unexpected privacy or file limits.';
  end if;
end;
$preflight$;

create table public.profile_photo_cleanup (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null
    references public.profiles (id) on delete restrict,
  storage_path text not null unique
    check (
      storage_path ~
        '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$'
    ),
  queued_at timestamptz not null default now(),
  cleaned_at timestamptz,
  last_error text
);

create index profile_photo_cleanup_pending_idx
  on public.profile_photo_cleanup (queued_at, id)
  where cleaned_at is null;

alter table public.profile_photo_cleanup enable row level security;
revoke all on table public.profile_photo_cleanup
  from public, anon, authenticated, service_role;
grant select, insert, update on table public.profile_photo_cleanup
  to service_role;

drop function public.set_profile_avatar_path_by_server(uuid, uuid, text);

create function public.set_profile_avatar_path_by_server(
  target_profile_id uuid,
  actor_profile_id uuid,
  new_avatar_path text
)
returns text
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
    and new_avatar_path !~
      '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$' then
    raise exception 'Profile photo path must be an opaque WebP object name';
  end if;

  select profile.status
  into actor_status
  from public.profiles as profile
  where profile.id = actor_profile_id;

  if not found or actor_status <> 'active'::public.profile_status then
    raise exception 'An active profile is required to change its photo';
  end if;

  if new_avatar_path is not null and exists (
    select 1
    from public.profiles as profile
    where profile.avatar_path = new_avatar_path
      and profile.id <> target_profile_id
  ) then
    raise exception 'The selected profile photo path is already in use';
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

    if previous_avatar_path is not null then
      insert into public.profile_photo_cleanup (
        profile_id,
        storage_path
      )
      values (
        target_profile_id,
        previous_avatar_path
      );
    end if;
  end if;

  return previous_avatar_path;
end;
$$;

revoke all on function public.set_profile_avatar_path_by_server(uuid, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.set_profile_avatar_path_by_server(uuid, uuid, text)
  to service_role;

commit;
