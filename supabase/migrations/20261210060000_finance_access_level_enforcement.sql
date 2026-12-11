begin;

do $preflight$
begin
  if to_regclass('public.finance_access') is null
    or to_regprocedure('public.current_user_role()') is null
    or to_regprocedure('public.has_finance_access(text)') is null then
    raise exception
      'Preflight failed: finance access foundation objects are missing.';
  end if;

  if (
    select count(*)
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'finance_access'
      and column_name in ('user_id', 'access_level', 'revoked_at')
  ) <> 3 then
    raise exception
      'Preflight failed: expected finance_access columns are missing.';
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
  if actor_role is null then
    return false;
  end if;

  if actor_role = 'super_admin'::public.app_role then
    return true;
  end if;

  if actor_role <> 'accountant'::public.app_role then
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

revoke all on function public.has_finance_access(text)
  from public, anon, authenticated, service_role;
grant execute on function public.has_finance_access(text)
  to authenticated;

commit;
