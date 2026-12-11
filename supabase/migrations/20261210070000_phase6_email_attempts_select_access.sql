begin;

do $preflight$
begin
  if to_regclass('public.email_attempts') is null then
    raise exception 'Preflight failed: apply the Phase 6 notification migration first.';
  end if;

  if not exists (
    select 1
    from pg_class
    where oid = to_regclass('public.email_attempts')
      and relrowsecurity
  ) then
    raise exception 'Preflight failed: email_attempts must retain row-level security.';
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'email_attempts'
      and policyname = 'email_attempts_admin_select'
      and cmd = 'SELECT'
  ) then
    raise exception 'Preflight failed: the admin-only email_attempts policy is missing.';
  end if;
end;
$preflight$;

grant select on table public.email_attempts to authenticated;

commit;
