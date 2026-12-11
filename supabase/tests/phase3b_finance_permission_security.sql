-- Manual Phase 3B permission-foundation test for the Supabase SQL Editor.
-- All Auth users, profiles, finance grants, audit events, claims and results
-- are synthetic and live inside one transaction. Run the entire script once.
begin;
set transaction isolation level repeatable read;

do $preflight$
begin
  if to_regclass('public.finance_access') is null
    or to_regprocedure('public.has_finance_access(text)') is null
    or to_regprocedure('public.change_staff_role(uuid,public.app_role)') is null then
    raise exception
      'Phase 3B test stopped: apply and verify the finance-permission migration first.';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_class as relation
    where relation.oid = 'public.finance_access'::regclass
      and relation.relrowsecurity
  ) then
    raise exception
      'Phase 3B test stopped: RLS is not enabled on public.finance_access.';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_trigger as trigger_info
    where trigger_info.tgrelid = 'auth.users'::regclass
      and not trigger_info.tgisinternal
  ) then
    raise exception
      'Phase 3B test stopped: auth.users has a custom trigger. Review it before inserting temporary Auth users.';
  end if;
end;
$preflight$;

create temporary table phase3b_fixture_ids (
  super_admin_id uuid not null,
  admin_id uuid not null,
  manager_id uuid not null,
  employee_id uuid not null,
  client_id uuid not null,
  view_user_id uuid not null,
  revoked_user_id uuid not null
) on commit drop;

insert into pg_temp.phase3b_fixture_ids
values (
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid()
);

create temporary table phase3b_test_results (
  test_name text primary key,
  passed boolean not null,
  details text not null
) on commit drop;

create function pg_temp.phase3b_set_actor(
  test_user_id uuid,
  assurance_level text
)
returns void
language plpgsql
as $$
begin
  perform pg_catalog.set_config(
    'request.jwt.claim.role',
    'authenticated',
    true
  );
  perform pg_catalog.set_config(
    'request.jwt.claim.sub',
    coalesce(test_user_id::text, ''),
    true
  );
  perform pg_catalog.set_config(
    'request.jwt.claims',
    pg_catalog.jsonb_build_object(
      'sub', test_user_id,
      'role', 'authenticated',
      'aal', assurance_level
    )::text,
    true
  );
end;
$$;

insert into auth.users (
  id,
  aud,
  role,
  email,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data
)
select fixture.user_id,
       'authenticated',
       'authenticated',
       'phase3b-rollback-test-' || fixture.role_name || '-'
         || fixture.user_id::text || '@example.invalid',
       now(),
       jsonb_build_object(
         'provider', 'email',
         'providers', jsonb_build_array('email')
       ),
       jsonb_build_object('full_name', 'Phase 3B rollback test user')
from pg_temp.phase3b_fixture_ids as ids
cross join lateral (
  values
    (ids.super_admin_id, 'super-admin'),
    (ids.admin_id, 'admin'),
    (ids.manager_id, 'manager'),
    (ids.employee_id, 'employee'),
    (ids.client_id, 'client'),
    (ids.view_user_id, 'view-user'),
    (ids.revoked_user_id, 'revoked-user')
) as fixture(user_id, role_name);

insert into public.profiles (id, email, full_name, role, status)
select fixture.user_id,
       'phase3b-rollback-test-' || fixture.role_name || '-'
         || fixture.user_id::text || '@example.invalid',
       'Phase 3B rollback test user',
       fixture.app_role,
       'active'::public.profile_status
from pg_temp.phase3b_fixture_ids as ids
cross join lateral (
  values
    (ids.super_admin_id, 'super-admin', 'super_admin'::public.app_role),
    (ids.admin_id, 'admin', 'admin'::public.app_role),
    (ids.manager_id, 'manager', 'manager'::public.app_role),
    (ids.employee_id, 'employee', 'employee'::public.app_role),
    (ids.client_id, 'client', 'client'::public.app_role),
    (ids.view_user_id, 'view-user', 'employee'::public.app_role),
    (ids.revoked_user_id, 'revoked-user', 'employee'::public.app_role)
) as fixture(user_id, role_name, app_role);

do $grant_temp_access$
declare
  temp_schema name;
begin
  select namespace.nspname
  into temp_schema
  from pg_catalog.pg_namespace as namespace
  where namespace.oid = pg_catalog.pg_my_temp_schema();

  execute pg_catalog.format(
    'grant usage on schema %I to authenticated',
    temp_schema
  );
end;
$grant_temp_access$;

grant select on table pg_temp.phase3b_fixture_ids to authenticated;
grant select, insert on table pg_temp.phase3b_test_results to authenticated;
grant execute on function pg_temp.phase3b_set_actor(uuid, text)
  to authenticated;

select pg_temp.phase3b_set_actor(ids.super_admin_id, 'aal2')
from pg_temp.phase3b_fixture_ids as ids;
set local role authenticated;

-- Finance access is granted only through the accountant role.
select public.change_staff_role(
  ids.view_user_id,
  'accountant'::public.app_role
)
from pg_temp.phase3b_fixture_ids as ids;
select public.change_staff_role(
  ids.revoked_user_id,
  'accountant'::public.app_role
)
from pg_temp.phase3b_fixture_ids as ids;

update public.finance_access
set access_level = 'view'
where user_id = (select view_user_id from pg_temp.phase3b_fixture_ids);

update public.finance_access
set revoked_at = now()
where user_id = (select revoked_user_id from pg_temp.phase3b_fixture_ids);

reset role;

do $fixture_audit_check$
declare
  fixture record;
begin
  select * into fixture from pg_temp.phase3b_fixture_ids;

  if not exists (
    select 1
    from public.audit_logs
    where action = 'finance.access.granted'
      and entity_type = 'finance_access'
      and entity_id = fixture.view_user_id
  ) then
    raise exception
      'Phase 3B test stopped: the synthetic permission grant did not create its finance audit event.';
  end if;
end;
$fixture_audit_check$;

do $anonymous_check$
begin
  if has_function_privilege(
    'anon',
    'public.has_finance_access(text)',
    'execute'
  ) then
    raise exception
      'FAIL: anon can execute has_finance_access.';
  end if;

  perform pg_catalog.set_config('request.jwt.claim.role', 'anon', true);
  perform pg_catalog.set_config('request.jwt.claim.sub', '', true);
  perform pg_catalog.set_config('request.jwt.claims', '{"role":"anon"}', true);

  if public.has_finance_access('view') then
    raise exception
      'FAIL: an unauthenticated JWT passed has_finance_access.';
  end if;

  insert into pg_temp.phase3b_test_results
  values (
    'Unauthenticated session cannot execute or pass finance authorization',
    true,
    'anon has no EXECUTE privilege, and a JWT without an authenticated profile receives false.'
  );
end;
$anonymous_check$;

set local role authenticated;

do $helper_checks$
declare
  fixture record;
begin
  select * into fixture from pg_temp.phase3b_fixture_ids;

  perform pg_temp.phase3b_set_actor(fixture.admin_id, 'aal2');
  if public.has_finance_access('view') then
    raise exception 'FAIL: An administrator without a grant passed finance access.';
  end if;
  insert into pg_temp.phase3b_test_results
  values (
    'Admin without a grant is denied',
    true,
    'The active AAL2 administrator has no finance_access row.'
  );

  perform pg_temp.phase3b_set_actor(fixture.manager_id, 'aal2');
  if public.has_finance_access('view') then
    raise exception 'FAIL: A manager without a grant passed finance access.';
  end if;
  insert into pg_temp.phase3b_test_results
  values (
    'Manager without a grant is denied',
    true,
    'The active AAL2 manager has no finance_access row.'
  );

  perform pg_temp.phase3b_set_actor(fixture.employee_id, 'aal2');
  if public.has_finance_access('view') then
    raise exception 'FAIL: An employee without a grant passed finance access.';
  end if;
  insert into pg_temp.phase3b_test_results
  values (
    'Employee without a grant is denied',
    true,
    'The active AAL2 employee has no finance_access row.'
  );

  perform pg_temp.phase3b_set_actor(fixture.client_id, 'aal2');
  if public.has_finance_access('view') then
    raise exception 'FAIL: A client passed finance access.';
  end if;
  insert into pg_temp.phase3b_test_results
  values (
    'Client is denied',
    true,
    'A client role cannot receive finance access through the staff permission table.'
  );

  perform pg_temp.phase3b_set_actor(fixture.super_admin_id, 'aal1');
  if public.has_finance_access('view') then
    raise exception 'FAIL: A Super Administrator at AAL1 passed finance access.';
  end if;
  insert into pg_temp.phase3b_test_results
  values (
    'Super Administrator without AAL2 is denied',
    true,
    'The Super Administrator role does not bypass the AAL2 requirement.'
  );

  perform pg_temp.phase3b_set_actor(fixture.super_admin_id, 'aal2');
  if not public.has_finance_access('full') then
    raise exception
      'FAIL: An AAL2 Super Administrator did not receive implicit full finance access.';
  end if;
  insert into pg_temp.phase3b_test_results
  values (
    'AAL2 Super Administrator has implicit full finance access',
    true,
    'The Super Administrator receives full access without a finance_access row.'
  );

  perform pg_temp.phase3b_set_actor(fixture.view_user_id, 'aal2');
  if not public.has_finance_access('view')
    or public.has_finance_access('full') then
    raise exception
      'FAIL: A view-only user did not pass view and fail full authorization.';
  end if;
  insert into pg_temp.phase3b_test_results
  values (
    'View grant allows view but not full',
    true,
    'The view-level grant succeeds only for the view requirement at AAL2.'
  );

  perform pg_temp.phase3b_set_actor(fixture.revoked_user_id, 'aal2');
  if public.has_finance_access('view') then
    raise exception 'FAIL: A revoked user passed finance access.';
  end if;
  insert into pg_temp.phase3b_test_results
  values (
    'Revoked grant is denied',
    true,
    'A revoked finance_access row grants no access.'
  );
end;
$helper_checks$;

do $admin_audit_check$
declare
  fixture record;
  visible_finance_events bigint;
begin
  select * into fixture from pg_temp.phase3b_fixture_ids;
  perform pg_temp.phase3b_set_actor(fixture.admin_id, 'aal2');

  select count(*)
  into visible_finance_events
  from public.audit_logs
  where entity_type = 'finance_access'
    and entity_id = fixture.view_user_id;

  if visible_finance_events <> 0 then
    raise exception
      'FAIL: An administrator without finance access can read a finance audit event.';
  end if;

  insert into pg_temp.phase3b_test_results
  values (
    'Finance audit events are invisible to an ungranted admin',
    true,
    'The finance audit event exists but the admin audit-log policy returns zero matching rows.'
  );
end;
$admin_audit_check$;

do $admin_write_denials$
declare
  fixture record;
  affected_rows bigint;
  error_state text;
  denied boolean;
begin
  select * into fixture from pg_temp.phase3b_fixture_ids;
  perform pg_temp.phase3b_set_actor(fixture.admin_id, 'aal2');

  denied := false;
  begin
    insert into public.finance_access (user_id, access_level)
    values (fixture.manager_id, 'view');
  exception when others then
    get stacked diagnostics error_state = returned_sqlstate;
    if error_state <> 'P0001' then
      raise;
    end if;
    denied := true;
  end;
  if not denied then
    raise exception 'FAIL: An administrator inserted a finance grant.';
  end if;
  insert into pg_temp.phase3b_test_results
  values (
    'Only an AAL2 Super Administrator can insert finance access',
    true,
    'The AAL2 administrator was rejected by the finance-access guard.'
  );

  update public.finance_access
  set access_level = 'full'
  where user_id = fixture.view_user_id;
  get diagnostics affected_rows = row_count;
  if affected_rows <> 0 then
    raise exception 'FAIL: An administrator changed a finance grant.';
  end if;

  update public.finance_access
  set revoked_at = now()
  where user_id = fixture.view_user_id;
  get diagnostics affected_rows = row_count;
  if affected_rows <> 0 then
    raise exception 'FAIL: An administrator revoked a finance grant.';
  end if;

  insert into pg_temp.phase3b_test_results
  values (
    'Only an AAL2 Super Administrator can change or revoke finance access',
    true,
    'Both update attempts affected zero rows under the Super Administrator-only RLS policy.'
  );
end;
$admin_write_denials$;

do $admin_role_change_denial$
declare
  fixture record;
  error_state text;
  denied boolean := false;
begin
  select * into fixture from pg_temp.phase3b_fixture_ids;
  perform pg_temp.phase3b_set_actor(fixture.admin_id, 'aal2');

  begin
    perform public.change_staff_role(
      fixture.employee_id,
      'accountant'::public.app_role
    );
  exception when others then
    get stacked diagnostics error_state = returned_sqlstate;
    if error_state <> 'P0001' then
      raise;
    end if;
    denied := true;
  end;

  if not denied then
    raise exception
      'FAIL: An administrator changed a staff role through change_staff_role.';
  end if;

  insert into pg_temp.phase3b_test_results
  values (
    'change_staff_role rejects an administrator',
    true,
    'Only an AAL2 Super Administrator can call the guarded role-change function.'
  );
end;
$admin_role_change_denial$;

do $aal1_write_denials$
declare
  fixture record;
  affected_rows bigint;
  error_state text;
  denied boolean;
begin
  select * into fixture from pg_temp.phase3b_fixture_ids;
  perform pg_temp.phase3b_set_actor(fixture.super_admin_id, 'aal1');

  denied := false;
  begin
    insert into public.finance_access (user_id, access_level)
    values (fixture.manager_id, 'view');
  exception when others then
    get stacked diagnostics error_state = returned_sqlstate;
    if error_state <> 'P0001' then
      raise;
    end if;
    denied := true;
  end;
  if not denied then
    raise exception 'FAIL: An AAL1 Super Administrator inserted finance access.';
  end if;

  update public.finance_access
  set access_level = 'full'
  where user_id = fixture.view_user_id;
  get diagnostics affected_rows = row_count;
  if affected_rows <> 0 then
    raise exception 'FAIL: An AAL1 Super Administrator changed finance access.';
  end if;

  update public.finance_access
  set revoked_at = now()
  where user_id = fixture.view_user_id;
  get diagnostics affected_rows = row_count;
  if affected_rows <> 0 then
    raise exception 'FAIL: An AAL1 Super Administrator revoked finance access.';
  end if;

  insert into pg_temp.phase3b_test_results
  values (
    'AAL1 Super Administrator cannot insert, change, or revoke finance access',
    true,
    'The insert was rejected and both updates affected zero rows without AAL2.'
  );
end;
$aal1_write_denials$;

do $aal1_role_change_denial$
declare
  fixture record;
  error_state text;
  denied boolean := false;
begin
  select * into fixture from pg_temp.phase3b_fixture_ids;
  perform pg_temp.phase3b_set_actor(fixture.super_admin_id, 'aal1');

  begin
    perform public.change_staff_role(
      fixture.employee_id,
      'accountant'::public.app_role
    );
  exception when others then
    get stacked diagnostics error_state = returned_sqlstate;
    if error_state <> 'P0001' then
      raise;
    end if;
    denied := true;
  end;

  if not denied then
    raise exception
      'FAIL: An AAL1 Super Administrator changed a staff role.';
  end if;

  insert into pg_temp.phase3b_test_results
  values (
    'change_staff_role rejects a Super Administrator without AAL2',
    true,
    'The role-change function rejects the Super Administrator session at AAL1.'
  );
end;
$aal1_role_change_denial$;

do $aal2_super_admin_permissions$
declare
  fixture record;
  affected_rows bigint;
  delete_denied boolean := false;
  non_accountant_grant_denied boolean := false;
  error_state text;
begin
  select * into fixture from pg_temp.phase3b_fixture_ids;
  perform pg_temp.phase3b_set_actor(fixture.super_admin_id, 'aal2');

  begin
    insert into public.finance_access (user_id, access_level)
    values (fixture.employee_id, 'view');
  exception when others then
    get stacked diagnostics error_state = returned_sqlstate;
    if error_state <> 'P0001' then
      raise;
    end if;
    non_accountant_grant_denied := true;
  end;
  if not non_accountant_grant_denied then
    raise exception 'FAIL: Finance access was granted to a non-accountant.';
  end if;

  update public.finance_access
  set access_level = 'full'
  where user_id = fixture.view_user_id;
  get diagnostics affected_rows = row_count;
  if affected_rows <> 1 then
    raise exception 'FAIL: The AAL2 Super Administrator could not change a grant.';
  end if;
  insert into pg_temp.phase3b_test_results
  values (
    'AAL2 Super Administrator can change finance access',
    true,
    'The grant changed from view to full.'
  );

  update public.finance_access
  set revoked_at = now()
  where user_id = fixture.view_user_id;
  get diagnostics affected_rows = row_count;
  if affected_rows <> 1 then
    raise exception 'FAIL: The AAL2 Super Administrator could not revoke a grant.';
  end if;
  insert into pg_temp.phase3b_test_results
  values (
    'AAL2 Super Administrator can revoke finance access',
    true,
    'The grant was revoked and retained as a row.'
  );

  if not exists (
    select 1
    from public.audit_logs
    where actor_id = fixture.super_admin_id
      and entity_type = 'finance_access'
      and entity_id = fixture.view_user_id
      and action = 'finance.access.granted'
  ) or not exists (
    select 1
    from public.audit_logs
    where actor_id = fixture.super_admin_id
      and entity_type = 'finance_access'
      and entity_id = fixture.view_user_id
      and action = 'finance.access.changed'
  ) or not exists (
    select 1
    from public.audit_logs
    where actor_id = fixture.super_admin_id
      and entity_type = 'finance_access'
      and entity_id = fixture.view_user_id
      and action = 'finance.access.revoked'
  ) then
    raise exception
      'FAIL: Grant, change, and revoke were not all audit-logged.';
  end if;
  insert into pg_temp.phase3b_test_results
  values (
    'Finance access grant, change, and revoke are audit-logged',
    true,
    'Each event has the Super Administrator actor and the finance-access entity.'
  );

  begin
    delete from public.finance_access
    where user_id = fixture.view_user_id;
    get diagnostics affected_rows = row_count;
  exception when insufficient_privilege then
    delete_denied := true;
    affected_rows := 0;
  end;

  if not delete_denied and affected_rows <> 0 then
    raise exception 'FAIL: A finance_access row was hard-deleted.';
  end if;

  if not exists (
    select 1
    from public.finance_access
    where user_id = fixture.view_user_id
      and revoked_at is not null
  ) then
    raise exception
      'FAIL: The finance_access history row disappeared after the delete attempt.';
  end if;

  insert into pg_temp.phase3b_test_results
  values (
    'finance_access rows cannot be deleted',
    true,
    'Authenticated has no DELETE grant and the revoked history row remains.'
  );
end;
$aal2_super_admin_permissions$;

do $aal2_role_change$
declare
  fixture record;
begin
  select * into fixture from pg_temp.phase3b_fixture_ids;
  perform pg_temp.phase3b_set_actor(fixture.super_admin_id, 'aal2');

  perform public.change_staff_role(
    fixture.employee_id,
    'accountant'::public.app_role
  );

  if not exists (
    select 1
    from public.profiles
    where id = fixture.employee_id
      and role = 'accountant'::public.app_role
  ) then
    raise exception
      'FAIL: The AAL2 Super Administrator role change did not assign accountant.';
  end if;

  if not exists (
    select 1
    from public.finance_access
    where user_id = fixture.employee_id
      and access_level = 'full'
      and grant_source = 'accountant_role'
      and revoked_at is null
  ) then
    raise exception
      'FAIL: Assigning accountant did not provision an active full finance grant.';
  end if;

  insert into pg_temp.phase3b_test_results
  values (
    'AAL2 Super Administrator can change staff role and accountant gets full access',
    true,
    'The role change succeeded and its trigger provisioned an active full accountant grant.'
  );
end;
$aal2_role_change$;

do $accountant_access_check$
declare
  fixture record;
begin
  select * into fixture from pg_temp.phase3b_fixture_ids;
  perform pg_temp.phase3b_set_actor(fixture.employee_id, 'aal2');

  if not public.has_finance_access('full') then
    raise exception
      'FAIL: The newly assigned accountant did not pass the full finance check.';
  end if;

  insert into pg_temp.phase3b_test_results
  values (
    'Accountant role provisions full AAL2 finance access',
    true,
    'The accountant role has its separately recorded full finance grant.'
  );
end;
$accountant_access_check$;

reset role;

do $delete_trigger_check$
declare
  fixture record;
  error_state text;
  error_message text;
  denied boolean := false;
begin
  select * into fixture from pg_temp.phase3b_fixture_ids;
  perform pg_catalog.set_config(
    'request.jwt.claim.role',
    'authenticated',
    true
  );
  perform pg_catalog.set_config(
    'request.jwt.claim.sub',
    fixture.super_admin_id::text,
    true
  );
  perform pg_catalog.set_config(
    'request.jwt.claims',
    pg_catalog.jsonb_build_object(
      'sub', fixture.super_admin_id,
      'role', 'authenticated',
      'aal', 'aal2'
    )::text,
    true
  );

  begin
    delete from public.finance_access
    where user_id = fixture.employee_id;
  exception when others then
    get stacked diagnostics
      error_state = returned_sqlstate,
      error_message = message_text;
    if error_state <> 'P0001'
      or error_message <> 'Finance access history cannot be deleted' then
      raise;
    end if;
    denied := true;
  end;

  if not denied
    or not exists (
      select 1
      from public.finance_access
      where user_id = fixture.employee_id
    ) then
    raise exception
      'FAIL: The finance_access delete-protection trigger did not preserve the history row.';
  end if;

  insert into pg_temp.phase3b_test_results
  values (
    'Delete-protection trigger rejects privileged delete attempts',
    true,
    'The append-only finance_access trigger rejected DELETE and preserved the row.'
  );
end;
$delete_trigger_check$;

select test_name, passed, details
from pg_temp.phase3b_test_results
order by test_name;

rollback;
