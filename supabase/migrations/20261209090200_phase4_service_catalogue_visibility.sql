begin;

do $preflight$
begin
  if to_regclass('public.services') is null
    or to_regclass('public.client_subscriptions') is null
    or to_regclass('public.staff_assignments') is null
    or to_regclass('public.client_staff_details') is null
    or to_regprocedure('public.is_admin()') is null
    or to_regprocedure('public.is_assigned_to_client(uuid)') is null
    or to_regprocedure('public.is_subscribed_to_service(uuid)') is null then
    raise exception
      'Preflight failed: apply and verify the Phase 4 services migration first.';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_class as relation
    where relation.oid = 'public.services'::regclass
      and relation.relrowsecurity
  ) or not exists (
    select 1
    from pg_catalog.pg_policy as policy
    where policy.polrelid = 'public.services'::regclass
      and policy.polname = 'services_select_authorized'
  ) then
    raise exception
      'Preflight failed: the services RLS policy is missing or disabled.';
  end if;
end;
$preflight$;

create or replace function public.is_assigned_to_service(
  target_service_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.client_subscriptions as subscription
    where subscription.service_id = target_service_id
      and public.is_assigned_to_client(subscription.client_id)
  );
$$;

drop policy services_select_authorized
  on public.services;

create policy services_select_authorized
  on public.services
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (select public.is_assigned_to_service(id))
    or (active and (select public.is_subscribed_to_service(id)))
  );

revoke all on function public.is_assigned_to_service(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.is_assigned_to_service(uuid)
  to authenticated;

commit;
