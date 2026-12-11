create type public.app_role as enum (
  'super_admin',
  'admin',
  'manager',
  'employee',
  'client'
);

create type public.profile_status as enum (
  'invited',
  'active',
  'suspended'
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete restrict,
  email text not null,
  full_name text,
  phone text,
  avatar_url text,
  role public.app_role not null,
  status public.profile_status not null default 'invited',
  job_title text,
  timezone text not null default 'UTC',
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index profiles_email_lower_uidx
  on public.profiles (lower(email));

create index profiles_role_status_idx
  on public.profiles (role, status);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null check (length(trim(action)) > 0),
  entity_type text not null check (length(trim(entity_type)) > 0),
  entity_id uuid,
  old_data jsonb,
  new_data jsonb,
  ip_address inet,
  created_at timestamptz not null default now()
);

create index audit_logs_created_at_idx
  on public.audit_logs (created_at desc);

create index audit_logs_actor_created_at_idx
  on public.audit_logs (actor_id, created_at desc);

create index audit_logs_entity_idx
  on public.audit_logs (entity_type, entity_id);

create table public.workspace_settings (
  key text primary key check (length(trim(key)) > 0),
  value jsonb not null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

revoke all on schema public from public, anon, authenticated, service_role;
grant usage on schema public to authenticated, service_role;

create function public.current_user_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select profile.role
  from public.profiles as profile
  where profile.id = (select auth.uid())
    and profile.status = 'active'
  limit 1;
$$;

create function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    public.current_user_role() in (
      'super_admin'::public.app_role,
      'admin'::public.app_role,
      'manager'::public.app_role,
      'employee'::public.app_role
    ),
    false
  );
$$;

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    public.current_user_role() in (
      'super_admin'::public.app_role,
      'admin'::public.app_role
    ),
    false
  );
$$;

revoke all on function public.current_user_role()
  from public, anon, service_role;
revoke all on function public.is_staff()
  from public, anon, service_role;
revoke all on function public.is_admin()
  from public, anon, service_role;
grant execute on function public.current_user_role() to authenticated;
grant execute on function public.is_staff() to authenticated;
grant execute on function public.is_admin() to authenticated;

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();

revoke all on function public.set_updated_at()
  from public, anon, authenticated, service_role;

create trigger workspace_settings_set_updated_at
before update on public.workspace_settings
for each row
execute function public.set_updated_at();

create function public.protect_last_super_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  other_super_admin_count bigint;
  other_active_super_admin_count bigint;
begin
  if tg_op = 'INSERT' then
    if new.role = 'super_admin'::public.app_role then
      perform pg_catalog.pg_advisory_xact_lock(7438201, 1);
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if old.role = new.role and old.status = new.status then
      return new;
    end if;

    if old.role = 'super_admin'::public.app_role
      or new.role = 'super_admin'::public.app_role then
      perform pg_catalog.pg_advisory_xact_lock(7438201, 1);
    end if;

    if old.role = 'super_admin'::public.app_role
      and new.role <> 'super_admin'::public.app_role then
      select count(*)
      into other_super_admin_count
      from public.profiles as profile
      where profile.role = 'super_admin'::public.app_role
        and profile.id <> old.id;

      if other_super_admin_count = 0 then
        raise exception 'The last super administrator cannot be demoted or removed';
      end if;
    end if;

    if old.role = 'super_admin'::public.app_role
      and old.status = 'active'::public.profile_status
      and (new.role <> 'super_admin'::public.app_role
        or new.status <> 'active'::public.profile_status) then
      select count(*)
      into other_active_super_admin_count
      from public.profiles as profile
      where profile.role = 'super_admin'::public.app_role
        and profile.status = 'active'::public.profile_status
        and profile.id <> old.id;

      if other_active_super_admin_count = 0 then
        raise exception 'The last active super administrator cannot be suspended or demoted';
      end if;
    end if;

    return new;
  end if;

  if old.role = 'super_admin'::public.app_role then
    perform pg_catalog.pg_advisory_xact_lock(7438201, 1);

    select count(*)
    into other_super_admin_count
    from public.profiles as profile
    where profile.role = 'super_admin'::public.app_role
      and profile.id <> old.id;

    if other_super_admin_count = 0 then
      raise exception 'The last super administrator cannot be demoted or removed';
    end if;

    if old.status = 'active'::public.profile_status then
      select count(*)
      into other_active_super_admin_count
      from public.profiles as profile
      where profile.role = 'super_admin'::public.app_role
        and profile.status = 'active'::public.profile_status
        and profile.id <> old.id;

      if other_active_super_admin_count = 0 then
        raise exception 'The last active super administrator cannot be suspended or demoted';
      end if;
    end if;
  end if;

  return old;
end;
$$;

create trigger profiles_protect_last_super_admin
before insert or update or delete on public.profiles
for each row
execute function public.protect_last_super_admin();

revoke all on function public.protect_last_super_admin()
  from public, anon, authenticated, service_role;

create function public.prevent_audit_log_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_logs is append-only';
end;
$$;

create trigger audit_logs_prevent_mutation
before update or delete on public.audit_logs
for each row
execute function public.prevent_audit_log_mutation();

revoke all on function public.prevent_audit_log_mutation()
  from public, anon, authenticated, service_role;

alter table public.profiles enable row level security;
alter table public.audit_logs enable row level security;
alter table public.workspace_settings enable row level security;

revoke all on table public.profiles
  from public, anon, authenticated, service_role;
grant select on table public.profiles to authenticated;
grant update (full_name, phone, avatar_url, job_title, timezone)
  on table public.profiles to authenticated;
grant select, insert, update on table public.profiles to service_role;

create policy profiles_select_self
  on public.profiles
  for select
  to authenticated
  using (id = (select auth.uid()) and status <> 'suspended');

create policy profiles_select_admin
  on public.profiles
  for select
  to authenticated
  using ((select public.is_admin()));

create policy profiles_update_self
  on public.profiles
  for update
  to authenticated
  using (id = (select auth.uid()) and status = 'active')
  with check (id = (select auth.uid()) and status = 'active');

revoke all on table public.audit_logs
  from public, anon, authenticated, service_role;
grant select on table public.audit_logs to authenticated;
grant select, insert on table public.audit_logs to service_role;

create policy audit_logs_select_admin
  on public.audit_logs
  for select
  to authenticated
  using ((select public.is_admin()));

revoke all on table public.workspace_settings
  from public, anon, authenticated, service_role;
grant select, insert, update on table public.workspace_settings to authenticated;

create policy workspace_settings_select_admin
  on public.workspace_settings
  for select
  to authenticated
  using ((select public.is_admin()));

create policy workspace_settings_insert_admin
  on public.workspace_settings
  for insert
  to authenticated
  with check ((select public.is_admin()));

create policy workspace_settings_update_admin
  on public.workspace_settings
  for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
