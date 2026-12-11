begin;

do $preflight$
begin
  if to_regclass('storage.objects') is null
    or not exists (
      select 1
      from pg_catalog.pg_class as relation
      where relation.oid = 'storage.objects'::regclass
        and relation.relrowsecurity
    ) then
    raise exception
      'Profile photo migration stopped: Supabase Storage objects must exist with row-level security enabled.';
  end if;

  if to_regclass('public.profiles') is null
    or to_regclass('public.audit_logs') is null
    or not exists (
      select 1
      from pg_catalog.pg_attribute as attribute
      where attribute.attrelid = 'public.profiles'::regclass
        and attribute.attname = 'avatar_path'
        and not attribute.attisdropped
    )
    or to_regprocedure('public.can_view_profile_avatar(uuid)') is not null then
    raise exception
      'Profile photo migration stopped: apply the profile self-service draft first and confirm the avatar policy function is not already present.';
  end if;
end;
$preflight$;

do $bucket_preflight$
begin
  if exists (
    select 1
    from storage.buckets
    where id = 'quozira-profile-photos'
  ) then
    raise exception
      'Profile photo bucket already exists; inspect its privacy and size settings before continuing.';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_policy as policy
    where policy.polrelid = 'storage.objects'::regclass
      and policy.polname = 'profile_photos_no_browser_access'
  ) then
    raise exception
      'Profile photo policy already exists; inspect its privacy configuration before continuing.';
  end if;
end;
$bucket_preflight$;

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'quozira-profile-photos',
  'Quozira Profile Photos',
  false,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']::text[]
);

create policy profile_photos_no_browser_access
  on storage.objects
  as restrictive
  for all
  to anon, authenticated
  using (bucket_id <> 'quozira-profile-photos')
  with check (bucket_id <> 'quozira-profile-photos');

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

revoke all on function public.list_client_assigned_staff()
  from public, anon, authenticated, service_role;
grant execute on function public.list_client_assigned_staff()
  to authenticated;

revoke all on function public.can_view_profile_avatar(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.can_view_profile_avatar(uuid)
  to authenticated;

commit;
