-- Local-only staff-wide MFA RLS test. The runner must set
-- staff_mfa.local_only_test=on. Uses synthetic fixtures and ROLLBACK.
begin;

do $local_only_guard$
begin
  if current_setting('staff_mfa.local_only_test', true) is distinct from 'on' then
    raise exception 'Stopped: this test is restricted to the local PGlite runner.';
  end if;
end;
$local_only_guard$;

do $preflight$
begin
  if to_regprocedure('public.current_user_role()') is null
    or to_regprocedure('public.is_admin()') is null
    or to_regprocedure('public.is_staff()') is null then
    raise exception 'Draft test stopped: apply the staff-wide MFA migration first.';
  end if;
end;
$preflight$;

create temporary table staff_mfa_fixture_ids (
  super_admin_id uuid,
  admin_id uuid,
  manager_id uuid,
  employee_id uuid,
  accountant_id uuid,
  client_id uuid
) on commit drop;

insert into staff_mfa_fixture_ids
select
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid();

insert into auth.users (id, aud, role, email, email_confirmed_at)
select fixture.user_id, 'authenticated', 'authenticated',
       fixture.email, now()
from staff_mfa_fixture_ids as ids
cross join lateral (
  values
    (ids.super_admin_id, 'staff-mfa-rollback-super-admin@example.invalid'),
    (ids.admin_id, 'staff-mfa-rollback-admin@example.invalid'),
    (ids.manager_id, 'staff-mfa-rollback-manager@example.invalid'),
    (ids.employee_id, 'staff-mfa-rollback-employee@example.invalid'),
    (ids.accountant_id, 'staff-mfa-rollback-accountant@example.invalid'),
    (ids.client_id, 'staff-mfa-rollback-client@example.invalid')
) as fixture(user_id, email);

insert into public.profiles (id, email, role, status)
select fixture.user_id, fixture.email, fixture.profile_role,
       'active'::public.profile_status
from staff_mfa_fixture_ids as ids
cross join lateral (
  values
    (ids.super_admin_id, 'staff-mfa-rollback-super-admin@example.invalid', 'super_admin'::public.app_role),
    (ids.admin_id, 'staff-mfa-rollback-admin@example.invalid', 'admin'::public.app_role),
    (ids.manager_id, 'staff-mfa-rollback-manager@example.invalid', 'manager'::public.app_role),
    (ids.employee_id, 'staff-mfa-rollback-employee@example.invalid', 'employee'::public.app_role),
    (ids.accountant_id, 'staff-mfa-rollback-accountant@example.invalid', 'accountant'::public.app_role),
    (ids.client_id, 'staff-mfa-rollback-client@example.invalid', 'client'::public.app_role)
) as fixture(user_id, email, profile_role);

create function pg_temp.staff_mfa_set_actor(target_user_id uuid, aal text)
returns void
language sql
as $$
  select set_config('request.jwt.claim.sub', target_user_id::text, true);
  select set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', target_user_id::text,
      'role', 'authenticated',
      'aal', aal
    )::text,
    true
  );
$$;

create temporary table staff_mfa_assertions (
  test_name text primary key,
  passed boolean not null
) on commit drop;

do $assert_super_aal1$
declare
  fixture_ids staff_mfa_fixture_ids%rowtype;
begin
  select * into fixture_ids from staff_mfa_fixture_ids;
  perform pg_temp.staff_mfa_set_actor(fixture_ids.super_admin_id, 'aal1');
  insert into staff_mfa_assertions
  values (
    'Super Administrator AAL1 denied by is_staff',
    not public.is_staff()
  );
end;
$assert_super_aal1$;

do $assert_staff_aal2$
declare
  fixture_ids staff_mfa_fixture_ids%rowtype;
begin
  select * into fixture_ids from staff_mfa_fixture_ids;

  perform pg_temp.staff_mfa_set_actor(fixture_ids.super_admin_id, 'aal2');
  insert into staff_mfa_assertions
  values ('Super Administrator AAL2 is staff', public.is_staff());

  perform pg_temp.staff_mfa_set_actor(fixture_ids.admin_id, 'aal2');
  insert into staff_mfa_assertions
  values ('Admin AAL2 is staff', public.is_staff());

  perform pg_temp.staff_mfa_set_actor(fixture_ids.manager_id, 'aal2');
  insert into staff_mfa_assertions
  values ('Manager AAL2 is staff', public.is_staff());

  perform pg_temp.staff_mfa_set_actor(fixture_ids.employee_id, 'aal2');
  insert into staff_mfa_assertions
  values ('Employee AAL2 is staff', public.is_staff());

  perform pg_temp.staff_mfa_set_actor(fixture_ids.accountant_id, 'aal2');
  insert into staff_mfa_assertions
  values ('Accountant AAL2 is staff', public.is_staff());
end;
$assert_staff_aal2$;

do $assert_client_aal2$
declare
  fixture_ids staff_mfa_fixture_ids%rowtype;
begin
  select * into fixture_ids from staff_mfa_fixture_ids;
  perform pg_temp.staff_mfa_set_actor(fixture_ids.client_id, 'aal2');
  insert into staff_mfa_assertions
  values ('Client AAL2 is not staff', not public.is_staff());
end;
$assert_client_aal2$;

do $assert_admin_helper$
declare
  fixture_ids staff_mfa_fixture_ids%rowtype;
begin
  select * into fixture_ids from staff_mfa_fixture_ids;

  perform pg_temp.staff_mfa_set_actor(fixture_ids.super_admin_id, 'aal2');
  insert into staff_mfa_assertions
  values ('Super Administrator remains is_admin', public.is_admin());

  perform pg_temp.staff_mfa_set_actor(fixture_ids.admin_id, 'aal2');
  insert into staff_mfa_assertions
  values ('Admin remains is_admin', public.is_admin());

  perform pg_temp.staff_mfa_set_actor(fixture_ids.manager_id, 'aal2');
  insert into staff_mfa_assertions
  values ('Manager is not is_admin', not public.is_admin());

  perform pg_temp.staff_mfa_set_actor(fixture_ids.accountant_id, 'aal2');
  insert into staff_mfa_assertions
  values ('Accountant is not is_admin', not public.is_admin());
end;
$assert_admin_helper$;

select test_name, passed
from staff_mfa_assertions
order by test_name;

rollback;
