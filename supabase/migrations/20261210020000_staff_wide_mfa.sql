create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    ((select auth.jwt()) ->> 'aal') = 'aal2'
      and public.current_user_role() in (
        'super_admin'::public.app_role,
        'admin'::public.app_role
      ),
    false
  );
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    ((select auth.jwt()) ->> 'aal') = 'aal2'
      and public.current_user_role() in (
        'super_admin'::public.app_role,
        'admin'::public.app_role,
        'manager'::public.app_role,
        'employee'::public.app_role,
        'accountant'::public.app_role
      ),
    false
  );
$$;

revoke all on function public.is_admin()
  from public, anon, service_role;
grant execute on function public.is_admin() to authenticated;

revoke all on function public.is_staff()
  from public, anon, service_role;
grant execute on function public.is_staff() to authenticated;
