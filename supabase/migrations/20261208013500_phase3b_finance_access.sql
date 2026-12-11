begin;

do $preflight$
begin
  if exists (
    select 1
    from public.profiles
    where role = 'accountant'::public.app_role
  ) then
    raise exception
      'Existing accountant profiles found; stop and prepare an audited finance-access backfill before applying this migration';
  end if;
end;
$preflight$;

-- This helper is for login routing only. Keep is_staff() unchanged because it
-- is used by data policies and accountant must not gain general staff access.
create or replace function public.is_login_staff()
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
      'employee'::public.app_role,
      'accountant'::public.app_role
    ),
    false
  );
$$;

create or replace function public.is_super_admin_aal2()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    ((select auth.jwt()) ->> 'aal') = 'aal2'
      and public.current_user_role() = 'super_admin'::public.app_role,
    false
  );
$$;

create table public.finance_access (
  user_id uuid primary key
    references public.profiles (id) on delete restrict,
  access_level text not null
    check (access_level in ('view', 'full')),
  grant_source text not null
    check (grant_source in ('explicit', 'accountant_role')),
  granted_by uuid not null
    references public.profiles (id) on delete restrict,
  granted_at timestamptz not null default now(),
  changed_by uuid not null
    references public.profiles (id) on delete restrict,
  changed_at timestamptz not null default now(),
  revoked_by uuid
    references public.profiles (id) on delete restrict,
  revoked_at timestamptz,
  check ((revoked_at is null) = (revoked_by is null))
);

alter table public.finance_access enable row level security;

revoke all on table public.finance_access
  from public, anon, authenticated, service_role;
grant select on table public.finance_access to authenticated;
grant insert (user_id, access_level)
  on table public.finance_access to authenticated;
grant update (access_level, revoked_at)
  on table public.finance_access to authenticated;

create function public.validate_finance_access_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  target_role public.app_role;
begin
  if actor_id is null or not public.is_super_admin_aal2() then
    raise exception 'Finance access can only be changed by an AAL2 Super Administrator';
  end if;

  if actor_id = new.user_id then
    raise exception 'The Super Administrator does not manage their own implicit finance access';
  end if;

  if tg_op = 'INSERT' then
    select profile.role
    into target_role
    from public.profiles as profile
    where profile.id = new.user_id;

    if not found
      or target_role not in (
        'admin'::public.app_role,
        'manager'::public.app_role,
        'employee'::public.app_role,
        'accountant'::public.app_role
      ) then
      raise exception 'Finance access can only be granted to a staff profile';
    end if;

    new.granted_by := actor_id;
    new.granted_at := now();
    new.changed_by := actor_id;
    new.changed_at := now();
    new.revoked_by := null;
    new.revoked_at := null;

    if target_role = 'accountant'::public.app_role then
      new.access_level := 'full';
      new.grant_source := 'accountant_role';
    else
      new.grant_source := 'explicit';
    end if;

    return new;
  end if;

  if new.user_id is distinct from old.user_id then
    raise exception 'A finance permission cannot be reassigned to another user';
  end if;

  new.granted_by := old.granted_by;
  new.granted_at := old.granted_at;
  new.changed_by := actor_id;
  new.changed_at := now();

  if old.revoked_at is null and new.revoked_at is not null then
    new.revoked_at := now();
    new.revoked_by := actor_id;
  elsif old.revoked_at is not null and new.revoked_at is null then
    new.revoked_by := null;
  else
    new.revoked_by := old.revoked_by;
  end if;

  return new;
end;
$$;

create trigger finance_access_validate_change
before insert or update on public.finance_access
for each row
execute function public.validate_finance_access_change();

create function public.audit_finance_access_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  event_action text;
  old_values jsonb;
begin
  if tg_op = 'INSERT' then
    event_action := 'finance.access.granted';
    old_values := null;
  else
    if old.access_level is not distinct from new.access_level
      and old.grant_source is not distinct from new.grant_source
      and old.revoked_at is not distinct from new.revoked_at then
      return new;
    end if;

    old_values := jsonb_build_object(
      'user_id', old.user_id,
      'access_level', old.access_level,
      'grant_source', old.grant_source,
      'revoked_at', old.revoked_at
    );

    if old.revoked_at is null and new.revoked_at is not null then
      event_action := 'finance.access.revoked';
    elsif old.revoked_at is not null and new.revoked_at is null then
      event_action := 'finance.access.granted';
    else
      event_action := 'finance.access.changed';
    end if;
  end if;

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    old_data,
    new_data
  )
  values (
    new.changed_by,
    event_action,
    'finance_access',
    new.user_id,
    old_values,
    jsonb_build_object(
      'user_id', new.user_id,
      'access_level', new.access_level,
      'grant_source', new.grant_source,
      'revoked_at', new.revoked_at,
      'revoked_by', new.revoked_by
    )
  );

  return new;
end;
$$;

create trigger finance_access_audit_changes
after insert or update on public.finance_access
for each row
execute function public.audit_finance_access_change();

create function public.prevent_finance_access_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'Finance access history cannot be deleted';
end;
$$;

create trigger finance_access_prevent_delete
before delete on public.finance_access
for each row
execute function public.prevent_finance_access_delete();

create policy finance_access_select_super_admin
  on public.finance_access
  for select
  to authenticated
  using ((select public.is_super_admin_aal2()));

create policy finance_access_insert_super_admin
  on public.finance_access
  for insert
  to authenticated
  with check (
    (select public.is_super_admin_aal2())
    and granted_by = (select auth.uid())
    and user_id <> (select auth.uid())
    and revoked_at is null
  );

create policy finance_access_update_super_admin
  on public.finance_access
  for update
  to authenticated
  using (
    (select public.is_super_admin_aal2())
    and user_id <> (select auth.uid())
  )
  with check (
    (select public.is_super_admin_aal2())
    and user_id <> (select auth.uid())
  );

create or replace function public.has_finance_access(required_level text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor_role public.app_role;
begin
  if required_level is null
    or required_level not in ('view', 'full')
    or ((select auth.jwt()) ->> 'aal') is distinct from 'aal2' then
    return false;
  end if;

  actor_role := public.current_user_role();
  if actor_role is null then
    return false;
  end if;

  if actor_role = 'super_admin'::public.app_role then
    return true;
  end if;

  if actor_role not in (
    'admin'::public.app_role,
    'manager'::public.app_role,
    'employee'::public.app_role,
    'accountant'::public.app_role
  ) then
    return false;
  end if;

  return exists (
    select 1
    from public.finance_access as access
    where access.user_id = (select auth.uid())
      and access.revoked_at is null
      and (
        access.access_level = 'full'
        or (
          required_level = 'view'
          and access.access_level = 'view'
        )
      )
  );
end;
$$;

create function public.guard_accountant_role_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
begin
  if tg_op = 'INSERT' then
    if new.role = 'accountant'::public.app_role
      and (
        actor_id is null
        or actor_id = new.id
        or not public.is_super_admin_aal2()
      ) then
      raise exception 'Only an AAL2 Super Administrator can create an accountant profile';
    end if;

    return new;
  end if;

  if new.role is distinct from old.role
    and (
      old.role = 'accountant'::public.app_role
      or new.role = 'accountant'::public.app_role
    )
    and (
      actor_id is null
      or actor_id = new.id
      or not public.is_super_admin_aal2()
    ) then
    raise exception 'Only an AAL2 Super Administrator can assign or remove the accountant role';
  end if;

  return new;
end;
$$;

create trigger profiles_guard_accountant_role
before insert or update of role on public.profiles
for each row
execute function public.guard_accountant_role_change();

create function public.sync_accountant_finance_access()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.role = 'accountant'::public.app_role then
      insert into public.finance_access (user_id, access_level)
      values (new.id, 'full');
    end if;
    return new;
  end if;

  if new.role is not distinct from old.role then
    return new;
  end if;

  if new.role = 'accountant'::public.app_role then
    insert into public.finance_access (user_id, access_level)
    values (new.id, 'full')
    on conflict (user_id) do update
    set access_level = 'full',
        grant_source = 'accountant_role',
        revoked_at = null;
  elsif old.role = 'accountant'::public.app_role then
    update public.finance_access
    set revoked_at = now()
    where user_id = old.id
      and grant_source = 'accountant_role'
      and revoked_at is null;
  end if;

  return new;
end;
$$;

create trigger profiles_sync_accountant_finance_access
after insert or update of role on public.profiles
for each row
execute function public.sync_accountant_finance_access();

create function public.change_staff_role(
  target_user_id uuid,
  target_role public.app_role
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  previous_role public.app_role;
  action_name text;
  audit_entity text;
begin
  if actor_id is null or not public.is_super_admin_aal2() then
    raise exception 'Only an AAL2 Super Administrator can change staff roles';
  end if;

  if target_user_id = actor_id then
    raise exception 'A user cannot change their own role';
  end if;

  if target_role is null
    or target_role not in (
    'admin'::public.app_role,
    'manager'::public.app_role,
    'employee'::public.app_role,
    'accountant'::public.app_role
  ) then
    raise exception 'Only non-client staff roles can be assigned here';
  end if;

  select profile.role
  into previous_role
  from public.profiles as profile
  where profile.id = target_user_id
  for update;

  if not found then
    raise exception 'The target staff profile does not exist';
  end if;

  if previous_role = 'super_admin'::public.app_role then
    raise exception 'Super Administrator roles cannot be changed through this function';
  end if;

  if previous_role = target_role then
    return;
  end if;

  update public.profiles
  set role = target_role
  where id = target_user_id;

  if previous_role = 'accountant'::public.app_role
    or target_role = 'accountant'::public.app_role then
    action_name := 'finance.accountant_role_changed';
    audit_entity := 'finance_access';
  else
    action_name := 'profile.role_changed';
    audit_entity := 'profile';
  end if;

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
    action_name,
    audit_entity,
    target_user_id,
    jsonb_build_object('role', previous_role),
    jsonb_build_object('role', target_role)
  );
end;
$$;

drop policy if exists audit_logs_select_admin
  on public.audit_logs;

create policy audit_logs_select_admin_or_finance
  on public.audit_logs
  for select
  to authenticated
  using (
    (
      action like 'finance.%'
      or entity_type like 'finance%'
    )
    and (select public.has_finance_access('view'))
    or (
      action not like 'finance.%'
      and entity_type not like 'finance%'
      and (select public.is_admin())
    )
  );

revoke all on function public.is_login_staff()
  from public, anon, service_role;
revoke all on function public.is_super_admin_aal2()
  from public, anon, service_role;
revoke all on function public.has_finance_access(text)
  from public, anon, service_role;
revoke all on function public.validate_finance_access_change()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_finance_access_change()
  from public, anon, authenticated, service_role;
revoke all on function public.prevent_finance_access_delete()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_accountant_role_change()
  from public, anon, authenticated, service_role;
revoke all on function public.sync_accountant_finance_access()
  from public, anon, authenticated, service_role;
revoke all on function public.change_staff_role(uuid, public.app_role)
  from public, anon, service_role;

grant execute on function public.is_login_staff()
  to authenticated;
grant execute on function public.is_super_admin_aal2()
  to authenticated;
grant execute on function public.has_finance_access(text)
  to authenticated;
grant execute on function public.change_staff_role(uuid, public.app_role)
  to authenticated;

commit;
