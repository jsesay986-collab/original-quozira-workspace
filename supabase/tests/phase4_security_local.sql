-- Local-only Phase 4 RLS test. The runner must set phase4.local_only_test=on.
-- Uses synthetic fixtures and rolls the entire transaction back.
-- Do not run this file against either hosted Supabase project.
begin;

do $local_only_guard$
begin
  if current_setting('phase4.local_only_test', true) is distinct from 'on' then
    raise exception 'Stopped: this test is restricted to the local PGlite runner.';
  end if;
end;
$local_only_guard$;

do $preflight$
begin
  if to_regclass('public.services') is null
    or to_regclass('public.client_subscriptions') is null
    or to_regclass('public.projects') is null
    or to_regclass('public.project_members') is null
    or to_regclass('public.tasks') is null
    or to_regclass('public.time_entries') is null
    or to_regclass('public.work_requests') is null
    or to_regprocedure('public.is_assigned_to_service(uuid)') is null then
    raise exception
      'Draft test stopped: apply and verify the Phase 4 migrations first.';
  end if;
end;
$preflight$;

create temporary table phase4_fixture_ids (
  admin_id uuid not null,
  client_a_id uuid not null,
  client_b_id uuid not null,
  invited_client_id uuid not null,
  suspended_client_id uuid not null,
  manager_a_id uuid not null,
  employee_a_id uuid not null,
  employee_b_id uuid not null,
  unassigned_employee_id uuid not null,
  service_a_id uuid not null,
  service_b_id uuid not null,
  subscription_a_id uuid not null,
  subscription_b_id uuid not null,
  project_a_id uuid not null,
  project_b_id uuid not null,
  visible_task_a_id uuid not null,
  internal_task_a_id uuid not null,
  other_task_a_id uuid not null,
  visible_task_b_id uuid not null,
  request_a_id uuid not null,
  request_b_id uuid not null
) on commit drop;

insert into phase4_fixture_ids
select
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  gen_random_uuid();

insert into auth.users (id, aud, role, email, email_confirmed_at)
select fixture.user_id, 'authenticated', 'authenticated',
       fixture.email, now()
from phase4_fixture_ids as ids
cross join lateral (
  values
    (ids.admin_id, 'phase4-rollback-admin@example.invalid'),
    (ids.client_a_id, 'phase4-rollback-client-a@example.invalid'),
    (ids.client_b_id, 'phase4-rollback-client-b@example.invalid'),
    (ids.invited_client_id, 'phase4-rollback-invited@example.invalid'),
    (ids.suspended_client_id, 'phase4-rollback-suspended@example.invalid'),
    (ids.manager_a_id, 'phase4-rollback-manager-a@example.invalid'),
    (ids.employee_a_id, 'phase4-rollback-employee-a@example.invalid'),
    (ids.employee_b_id, 'phase4-rollback-employee-b@example.invalid'),
    (ids.unassigned_employee_id, 'phase4-rollback-unassigned@example.invalid')
) as fixture(user_id, email);

insert into public.profiles (id, email, role, status)
select fixture.user_id, fixture.email, fixture.profile_role, fixture.profile_status
from phase4_fixture_ids as ids
cross join lateral (
  values
    (ids.admin_id, 'phase4-rollback-admin@example.invalid', 'admin'::public.app_role, 'active'::public.profile_status),
    (ids.client_a_id, 'phase4-rollback-client-a@example.invalid', 'client'::public.app_role, 'active'::public.profile_status),
    (ids.client_b_id, 'phase4-rollback-client-b@example.invalid', 'client'::public.app_role, 'active'::public.profile_status),
    (ids.invited_client_id, 'phase4-rollback-invited@example.invalid', 'client'::public.app_role, 'invited'::public.profile_status),
    (ids.suspended_client_id, 'phase4-rollback-suspended@example.invalid', 'client'::public.app_role, 'active'::public.profile_status),
    (ids.manager_a_id, 'phase4-rollback-manager-a@example.invalid', 'manager'::public.app_role, 'active'::public.profile_status),
    (ids.employee_a_id, 'phase4-rollback-employee-a@example.invalid', 'employee'::public.app_role, 'active'::public.profile_status),
    (ids.employee_b_id, 'phase4-rollback-employee-b@example.invalid', 'employee'::public.app_role, 'active'::public.profile_status),
    (ids.unassigned_employee_id, 'phase4-rollback-unassigned@example.invalid', 'employee'::public.app_role, 'active'::public.profile_status)
) as fixture(user_id, email, profile_role, profile_status);

insert into public.clients (id, company_name)
select ids.client_a_id, '[PHASE 4 ROLLBACK TEST] Company A'
from phase4_fixture_ids as ids
union all
select ids.client_b_id, '[PHASE 4 ROLLBACK TEST] Company B'
from phase4_fixture_ids as ids;

update public.client_staff_details
set status = 'active'
where client_id in (
  select ids.client_a_id from phase4_fixture_ids as ids
  union all
  select ids.client_b_id from phase4_fixture_ids as ids
);

insert into public.client_users (client_id, user_id)
select ids.client_a_id, ids.client_a_id from phase4_fixture_ids as ids
union all
select ids.client_a_id, ids.invited_client_id from phase4_fixture_ids as ids
union all
select ids.client_a_id, ids.suspended_client_id from phase4_fixture_ids as ids
union all
select ids.client_b_id, ids.client_b_id from phase4_fixture_ids as ids;

update public.profiles
set status = 'suspended'
where id in (select ids.suspended_client_id from phase4_fixture_ids as ids);

insert into public.staff_assignments (
  employee_id, client_id, assignment_role, assigned_by
)
select ids.manager_a_id, ids.client_a_id, 'manager', ids.admin_id
from phase4_fixture_ids as ids
union all
select ids.employee_a_id, ids.client_a_id, 'employee', ids.admin_id
from phase4_fixture_ids as ids
union all
select ids.employee_b_id, ids.client_b_id, 'employee', ids.admin_id
from phase4_fixture_ids as ids;

select set_config('request.jwt.claim.sub', admin_id::text, true)
from phase4_fixture_ids;
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);

insert into public.services (
  id, name, category, description, hourly_rate_usd
)
select ids.service_a_id, '[TEST] Service A', 'customer_care', 'Synthetic local fixture', 1.00
from phase4_fixture_ids as ids
union all
select ids.service_b_id, '[TEST] Service B', 'quality_assurance', 'Synthetic local fixture', 2.00
from phase4_fixture_ids as ids;

insert into public.client_subscriptions (
  id, client_id, service_id, hours_per_month, hourly_rate_usd, start_date
)
select
  ids.subscription_a_id, ids.client_a_id, ids.service_a_id, 10, 3.00,
  date_trunc('month', current_date::timestamp)::date
from phase4_fixture_ids as ids
union all
select
  ids.subscription_b_id, ids.client_b_id, ids.service_b_id, 20, 4.00,
  date_trunc('month', current_date::timestamp)::date
from phase4_fixture_ids as ids;

insert into public.projects (
  id, client_id, name, manager_id, status
)
select ids.project_a_id, ids.client_a_id, '[TEST] Project A', ids.manager_a_id, 'active'
from phase4_fixture_ids as ids
union all
select ids.project_b_id, ids.client_b_id, '[TEST] Project B', null, 'active'
from phase4_fixture_ids as ids;

insert into public.project_members (project_id, user_id)
select ids.project_a_id, ids.employee_a_id from phase4_fixture_ids as ids
union all
select ids.project_b_id, ids.employee_b_id from phase4_fixture_ids as ids;

insert into public.tasks (
  id, project_id, title, assignee_id, client_visible
)
select ids.visible_task_a_id, ids.project_a_id, '[TEST] Visible task A', ids.employee_a_id, true
from phase4_fixture_ids as ids
union all
select ids.internal_task_a_id, ids.project_a_id, '[TEST] Internal task A', ids.employee_a_id, false
from phase4_fixture_ids as ids
union all
select ids.other_task_a_id, ids.project_a_id, '[TEST] Other task A', null, false
from phase4_fixture_ids as ids
union all
select ids.visible_task_b_id, ids.project_b_id, '[TEST] Visible task B', ids.employee_b_id, true
from phase4_fixture_ids as ids;

insert into public.time_entries (
  employee_id, client_id, subscription_id, project_id, task_id,
  work_date, hours, description
)
select
  ids.employee_a_id, ids.client_a_id, ids.subscription_a_id,
  ids.project_a_id, ids.visible_task_a_id, current_date, 4.50, 'Synthetic local hours'
from phase4_fixture_ids as ids
union all
select
  ids.employee_b_id, ids.client_b_id, ids.subscription_b_id,
  ids.project_b_id, ids.visible_task_b_id, current_date, 7.00, 'Synthetic local hours'
from phase4_fixture_ids as ids;

insert into public.work_requests (
  id, client_id, submitted_by, title, description
)
select ids.request_a_id, ids.client_a_id, ids.client_a_id, '[TEST] Request A', 'Synthetic local request'
from phase4_fixture_ids as ids
union all
select ids.request_b_id, ids.client_b_id, ids.client_b_id, '[TEST] Request B', 'Synthetic local request'
from phase4_fixture_ids as ids;

create temporary table phase4_test_results (
  test_name text primary key,
  passed boolean not null
) on commit drop;
grant insert on phase4_test_results to authenticated;
grant select on phase4_fixture_ids to authenticated;

do $schema_privilege_checks$
declare
  table_name text;
  rls_count integer;
begin
  select count(*)
  into rls_count
  from pg_catalog.pg_class as relation
  where relation.oid in (
    'public.services'::regclass,
    'public.client_subscriptions'::regclass,
    'public.time_entries'::regclass,
    'public.projects'::regclass,
    'public.project_members'::regclass,
    'public.tasks'::regclass,
    'public.work_requests'::regclass
  )
    and relation.relrowsecurity;

  if rls_count <> 7 then
    raise exception 'FAIL: RLS is not enabled on all seven Phase 4 tables.';
  end if;

  insert into phase4_test_results values ('RLS enabled on all seven Phase 4 tables', true);

  foreach table_name in array array[
    'services', 'client_subscriptions', 'time_entries', 'projects',
    'project_members', 'tasks', 'work_requests'
  ]
  loop
    if has_table_privilege('anon', 'public.' || table_name, 'SELECT')
      or has_table_privilege('anon', 'public.' || table_name, 'INSERT')
      or has_table_privilege('anon', 'public.' || table_name, 'UPDATE')
      or has_table_privilege('service_role', 'public.' || table_name, 'SELECT')
      or has_table_privilege('service_role', 'public.' || table_name, 'INSERT')
      or has_table_privilege('service_role', 'public.' || table_name, 'UPDATE')
      or has_table_privilege('authenticated', 'public.' || table_name, 'DELETE') then
      raise exception 'FAIL: Unexpected table privilege on public.% .', table_name;
    end if;
  end loop;

  if has_column_privilege(
    'authenticated',
    'public.work_requests',
    'converted_project_id',
    'UPDATE'
  ) then
    raise exception 'FAIL: Authenticated users can directly set a converted project link.';
  end if;

  if not has_column_privilege(
    'authenticated',
    'public.work_requests',
    'status',
    'UPDATE'
  ) then
    raise exception 'FAIL: Authenticated staff cannot update request status.';
  end if;

  insert into phase4_test_results values (
    'No anon or service_role access, no DELETE grants, and conversion links are protected',
    true
  );
end;
$schema_privilege_checks$;

set local role authenticated;
select set_config('request.jwt.claim.sub', admin_id::text, true)
from phase4_fixture_ids;
do $admin_catalogue_check$
declare
  row_count integer;
begin
  select count(id) into row_count from public.services;
  if row_count <> 2 then
    raise exception 'FAIL: An administrator cannot see the full service catalogue.';
  end if;
end;
$admin_catalogue_check$;

select set_config('request.jwt.claim.sub', client_a_id::text, true)
from phase4_fixture_ids;
select set_config('request.jwt.claims', '{"aal":"aal1"}', true);

do $client_a_checks$
declare
  row_count integer;
  affected_rows integer;
  usage_hours numeric;
  expected_project uuid;
  expected_task uuid;
  expected_request uuid;
  expected_service uuid;
  blocked boolean := false;
begin
  select project_a_id, visible_task_a_id, request_a_id, service_a_id
  into expected_project, expected_task, expected_request, expected_service
  from phase4_fixture_ids;

  select count(id) into row_count from public.client_subscriptions;
  if row_count <> 1 then
    raise exception 'FAIL: Client A did not see exactly its own subscription.';
  end if;
  insert into phase4_test_results values ('Client A sees only its own subscription', true);

  begin
    perform hourly_rate_usd from public.client_subscriptions;
  exception when insufficient_privilege then
    blocked := true;
  end;
  if not blocked then
    raise exception 'FAIL: Client A can read a subscription rate snapshot.';
  end if;
  insert into phase4_test_results values ('Client A cannot read subscription rate snapshots', true);

  blocked := false;
  begin
    perform hourly_rate_usd from public.services;
  exception when insufficient_privilege then
    blocked := true;
  end;
  if not blocked then
    raise exception 'FAIL: Client A can read the service catalogue rate.';
  end if;
  insert into phase4_test_results values ('Client A cannot read service catalogue rates', true);

  select count(id) into row_count from public.services;
  if row_count <> 1 then
    raise exception 'FAIL: Client A saw a service it is not subscribed to.';
  end if;

  select count(*) into row_count from public.admin_service_rate_cards();
  if row_count <> 0 then
    raise exception 'FAIL: Client A can read administrator service rate cards.';
  end if;
  select count(*) into row_count from public.admin_subscription_rate_cards();
  if row_count <> 0 then
    raise exception 'FAIL: Client A can read administrator subscription rate cards.';
  end if;
  insert into phase4_test_results values ('Client A cannot call administrator rate-card functions', true);

  select usage.hours_used
  into usage_hours
  from public.client_monthly_service_usage(current_date) as usage
  where usage.service_id = expected_service;
  if usage_hours <> 4.50 then
    raise exception 'FAIL: Client A monthly usage was not limited to its own time entry.';
  end if;
  insert into phase4_test_results values ('Client A sees only its aggregate monthly usage', true);

  select count(id) into row_count from public.time_entries;
  if row_count <> 0 then
    raise exception 'FAIL: Client A can read raw time-entry rows.';
  end if;
  insert into phase4_test_results values ('Client A cannot read raw time entries', true);

  select count(id) into row_count
  from public.projects
  where id = expected_project;
  if row_count <> 1 then
    raise exception 'FAIL: Client A cannot read its own project.';
  end if;
  select count(id) into row_count from public.projects;
  if row_count <> 1 then
    raise exception 'FAIL: Client A can read another company project.';
  end if;
  insert into phase4_test_results values ('Client A sees only its own project', true);

  select count(id) into row_count from public.tasks;
  if row_count <> 1 then
    raise exception 'FAIL: Client A can read an internal or another client task.';
  end if;
  select count(id) into row_count from public.tasks where id = expected_task;
  if row_count <> 1 then
    raise exception 'FAIL: Client A cannot read its client-visible task.';
  end if;
  insert into phase4_test_results values ('Client A sees only client-visible tasks for its project', true);

  select count(id) into row_count
  from public.work_requests
  where id = expected_request;
  if row_count <> 1 then
    raise exception 'FAIL: Client A cannot read its own work request.';
  end if;
  select count(id) into row_count from public.work_requests;
  if row_count <> 1 then
    raise exception 'FAIL: Client A can read another company''s work request.';
  end if;
  insert into phase4_test_results values ('Client A sees only its own work requests', true);

  begin
    insert into public.work_requests (client_id, submitted_by, title, description)
    select client_b_id, client_a_id, '[TEST] Forged request', 'Must be rejected'
    from phase4_fixture_ids;
  exception when insufficient_privilege then
    blocked := true;
  end;
  if not blocked then
    raise exception 'FAIL: Client A can submit a request for Client B.';
  end if;
  insert into phase4_test_results values ('Client A cannot submit a request for Client B', true);

  insert into public.work_requests (client_id, submitted_by, title, description)
  select client_a_id, client_a_id, '[TEST] Own request', 'Allowed synthetic request'
  from phase4_fixture_ids;
  insert into phase4_test_results values ('Client A can submit its own work request', true);

  select count(*) into row_count
  from public.list_project_staff((select client_a_id from phase4_fixture_ids));
  if row_count <> 0 then
    raise exception 'FAIL: Client A can enumerate assigned project staff.';
  end if;
  insert into phase4_test_results values ('Clients cannot enumerate project staff', true);

  blocked := false;
  begin
    perform public.convert_work_request_to_project(expected_request);
  exception when raise_exception then
    blocked := true;
  end;
  if not blocked then
    raise exception 'FAIL: Client A can convert a work request into a project.';
  end if;
  insert into phase4_test_results values ('Clients cannot convert work requests', true);

  update public.work_requests
  set status = 'declined'
  where id = expected_request;
  get diagnostics affected_rows = row_count;
  if affected_rows <> 0 then
    raise exception 'FAIL: Client A can change staff-controlled work-request status.';
  end if;
  insert into phase4_test_results values ('Client A cannot change work-request status', true);
end;
$client_a_checks$;

select set_config('request.jwt.claim.sub', invited_client_id::text, true)
from phase4_fixture_ids;
do $invited_client_checks$
declare
  row_count integer;
begin
  select count(id) into row_count from public.client_subscriptions;
  if row_count <> 0 then
    raise exception 'FAIL: An invited client can read subscriptions.';
  end if;
  select count(id) into row_count from public.projects;
  if row_count <> 0 then
    raise exception 'FAIL: An invited client can read projects.';
  end if;
  select count(id) into row_count from public.work_requests;
  if row_count <> 0 then
    raise exception 'FAIL: An invited client can read work requests.';
  end if;
  insert into phase4_test_results values ('Invited client sees no Phase 4 rows', true);
end;
$invited_client_checks$;

select set_config('request.jwt.claim.sub', suspended_client_id::text, true)
from phase4_fixture_ids;
do $suspended_client_checks$
declare
  row_count integer;
begin
  select count(id) into row_count from public.client_subscriptions;
  if row_count <> 0 then
    raise exception 'FAIL: A suspended client can read subscriptions.';
  end if;
  select count(id) into row_count from public.projects;
  if row_count <> 0 then
    raise exception 'FAIL: A suspended client can read projects.';
  end if;
  select count(id) into row_count from public.work_requests;
  if row_count <> 0 then
    raise exception 'FAIL: A suspended client can read work requests.';
  end if;
  insert into phase4_test_results values ('Suspended client sees no Phase 4 rows', true);
end;
$suspended_client_checks$;

select set_config('request.jwt.claim.sub', employee_a_id::text, true)
from phase4_fixture_ids;
do $employee_a_checks$
declare
  row_count integer;
  fixture record;
  blocked boolean := false;
begin
  select * into fixture from phase4_fixture_ids;

  select count(id) into row_count from public.projects;
  if row_count <> 1 then
    raise exception 'FAIL: Employee A can read a project outside its assigned client.';
  end if;
  select count(id) into row_count from public.tasks;
  if row_count <> 2 then
    raise exception 'FAIL: Employee A can see work tasks not assigned to it.';
  end if;
  select count(id) into row_count from public.client_subscriptions;
  if row_count <> 1 then
    raise exception 'FAIL: Employee A cannot read its assigned client subscription.';
  end if;
  select count(id) into row_count from public.services;
  if row_count <> 1
    or not exists (
      select 1
      from public.services
      where id = fixture.service_a_id
    )
    or exists (
      select 1
      from public.services
      where id = fixture.service_b_id
    ) then
    raise exception
      'FAIL: Employee A did not see only services tied to its assigned client.';
  end if;
  blocked := false;
  begin
    perform hourly_rate_usd from public.client_subscriptions;
  exception when insufficient_privilege then
    blocked := true;
  end;
  if not blocked then
    raise exception 'FAIL: Employee A can read a client subscription rate.';
  end if;
  insert into phase4_test_results values ('Employee A sees assigned client project and tasks only', true);

  insert into public.time_entries (
    employee_id, client_id, subscription_id, project_id, task_id,
    work_date, hours, description
  ) values (
    fixture.employee_a_id, fixture.client_a_id, fixture.subscription_a_id,
    fixture.project_a_id, fixture.visible_task_a_id, current_date, 1.25,
    'Synthetic local entry'
  );
  insert into phase4_test_results values ('Employee A can enter own assigned work time', true);

  begin
    insert into public.time_entries (
      employee_id, client_id, subscription_id, project_id, task_id,
      work_date, hours, description
    ) values (
      fixture.employee_b_id, fixture.client_b_id, fixture.subscription_b_id,
      fixture.project_b_id, fixture.visible_task_b_id, current_date, 1.25,
      'Must be rejected'
    );
  exception when insufficient_privilege then
    blocked := true;
  end;
  if not blocked then
    raise exception 'FAIL: Employee A can log time for Employee B or Client B.';
  end if;
  insert into phase4_test_results values ('Employee A cannot log another employee or client time', true);
end;
$employee_a_checks$;

select set_config('request.jwt.claim.sub', unassigned_employee_id::text, true)
from phase4_fixture_ids;
do $unassigned_employee_checks$
declare
  row_count integer;
begin
  select count(id) into row_count from public.services;
  if row_count <> 0 then
    raise exception 'FAIL: Unassigned employee saw the services catalogue.';
  end if;
  insert into phase4_test_results
  values ('Catalogue visibility is limited to admins and assigned clients', true);
end;
$unassigned_employee_checks$;

select set_config('request.jwt.claim.sub', manager_a_id::text, true)
from phase4_fixture_ids;
do $manager_checks$
declare
  fixture record;
  affected_rows integer;
  blocked boolean := false;
  staff_count integer;
  converted_project_id uuid;
  retried_project_id uuid;
  converted_request_status text;
  linked_project_id uuid;
begin
  select * into fixture from phase4_fixture_ids;

  if not public.can_manage_project(fixture.project_a_id)
    or public.can_manage_project(fixture.project_b_id) then
    raise exception 'FAIL: Manager project access is not scoped to its assigned client.';
  end if;
  select count(*) into staff_count
  from public.list_project_staff(fixture.client_a_id);
  if staff_count <> 2 then
    raise exception 'FAIL: The manager staff lookup omitted or exposed assigned profiles.';
  end if;
  select count(*) into staff_count
  from public.list_project_staff(fixture.client_b_id);
  if staff_count <> 0 then
    raise exception 'FAIL: The manager staff lookup exposed another client''s profiles.';
  end if;
  insert into phase4_test_results values (
    'Manager staff lookup is limited to assigned client profiles',
    true
  );

  select count(*) into affected_rows from public.admin_subscription_rate_cards();
  if affected_rows <> 0 then
    raise exception 'FAIL: A manager can read administrator subscription rate cards.';
  end if;
  begin
    update public.client_subscriptions
    set hourly_rate_usd = 99
    where id = fixture.subscription_a_id;
  exception when raise_exception then
    blocked := true;
  end;
  if not blocked then
    raise exception 'FAIL: A manager can change a subscription rate snapshot.';
  end if;

  update public.work_requests
  set status = 'reviewing'
  where id = fixture.request_a_id;
  get diagnostics affected_rows = row_count;
  if affected_rows <> 1 then
    raise exception 'FAIL: Assigned manager cannot update its client''s request.';
  end if;
  insert into phase4_test_results values ('Manager can manage assigned work but not rate snapshots', true);

  update public.work_requests
  set status = 'accepted'
  where id = fixture.request_a_id;
  select public.convert_work_request_to_project(fixture.request_a_id)
  into converted_project_id;
  select public.convert_work_request_to_project(fixture.request_a_id)
  into retried_project_id;
  select request.status, request.converted_project_id
  into converted_request_status, linked_project_id
  from public.work_requests as request
  where request.id = fixture.request_a_id;

  if converted_project_id is null
    or converted_project_id <> retried_project_id
    or converted_project_id <> linked_project_id
    or converted_request_status <> 'converted'
    or not exists (
      select 1
      from public.projects
      where id = converted_project_id
        and client_id = fixture.client_a_id
        and name = '[TEST] Request A'
        and status = 'planned'
    ) then
    raise exception 'FAIL: Request conversion was not atomic and idempotent.';
  end if;
  blocked := false;
  begin
    update public.work_requests
    set converted_project_id = fixture.project_b_id
    where id = fixture.request_a_id;
  exception when insufficient_privilege then
    blocked := true;
  end;
  if not blocked then
    raise exception 'FAIL: A manager can directly replace the converted project link.';
  end if;

  blocked := false;
  begin
    update public.work_requests
    set status = 'declined'
    where id = fixture.request_a_id;
  exception when raise_exception then
    blocked := true;
  end;
  if not blocked then
    raise exception 'FAIL: A manager can change the status of a converted request.';
  end if;

  insert into phase4_test_results values (
    'Accepted work request converts atomically and idempotently',
    true
  );
  insert into phase4_test_results values (
    'Converted request links and status cannot be changed directly',
    true
  );
end;
$manager_checks$;

select set_config('request.jwt.claim.sub', admin_id::text, true)
from phase4_fixture_ids;
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);
do $admin_rate_checks$
declare
  row_count integer;
begin
  select count(*) into row_count from public.admin_service_rate_cards();
  if row_count <> 2 then
    raise exception 'FAIL: AAL2 administrator cannot access service rate cards.';
  end if;

  select count(*) into row_count from public.admin_subscription_rate_cards();
  if row_count <> 2 then
    raise exception 'FAIL: AAL2 administrator cannot access subscription rate snapshots.';
  end if;
  select count(*) into row_count
  from public.admin_subscription_rate_cards() as rate_card
  where rate_card.monthly_cost_usd = rate_card.hours_per_month * rate_card.hourly_rate_usd;
  if row_count <> 2 then
    raise exception 'FAIL: Subscription monthly costs were not calculated from snapshot rates.';
  end if;
  insert into phase4_test_results values ('AAL2 administrator can read rate cards', true);
end;
$admin_rate_checks$;

reset role;

select test_name, passed
from phase4_test_results
order by test_name;

rollback;
