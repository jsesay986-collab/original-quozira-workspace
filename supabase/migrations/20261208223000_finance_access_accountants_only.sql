begin;

do $preflight$
begin
  if to_regclass('public.finance_access') is null
    or to_regclass('public.profiles') is null
    or to_regprocedure('public.current_user_role()') is null
    or to_regprocedure('public.has_finance_access(text)') is null then
    raise exception
      'Preflight failed: apply the foundation and finance-access migrations first.';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_enum as enum_value
    join pg_catalog.pg_type as enum_type
      on enum_type.oid = enum_value.enumtypid
    join pg_catalog.pg_namespace as enum_schema
      on enum_schema.oid = enum_type.typnamespace
    where enum_schema.nspname = 'public'
      and enum_type.typname = 'app_role'
      and enum_value.enumlabel = 'accountant'
  ) then
    raise exception
      'Preflight failed: public.app_role must include accountant.';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_trigger as trigger
    where trigger.tgrelid = 'public.finance_access'::regclass
      and trigger.tgname = 'finance_access_accountant_only'
      and not trigger.tgisinternal
  ) then
    raise exception
      'Preflight failed: finance_access_accountant_only already exists; inspect the prior migration state.';
  end if;
end;
$preflight$;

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
  if actor_role = 'super_admin'::public.app_role then
    return true;
  end if;

  if actor_role = 'accountant'::public.app_role then
    return true;
  end if;

  return false;
end;
$$;

create function public.guard_accountant_only_finance_grants()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_role public.app_role;
begin
  if tg_op = 'UPDATE' and new.revoked_at is not null then
    return new;
  end if;

  select profile.role
  into target_role
  from public.profiles as profile
  where profile.id = new.user_id;

  if target_role is distinct from 'accountant'::public.app_role then
    raise exception 'Finance access can only be granted to accountants';
  end if;

  return new;
end;
$$;

create trigger finance_access_accountant_only
before insert or update on public.finance_access
for each row
execute function public.guard_accountant_only_finance_grants();

revoke all on function public.has_finance_access(text)
  from public, anon, authenticated, service_role;
grant execute on function public.has_finance_access(text)
  to authenticated;

revoke all on function public.guard_accountant_only_finance_grants()
  from public, anon, authenticated, service_role;

commit;
