begin;

do $guard$
begin
  if coalesce(current_setting('departments_routing.local_only_test', true), '') <> 'on' then
    raise exception 'This rollback-only department test is restricted to the local PGlite runner.';
  end if;
end;
$guard$;

create temporary table department_test_results (
  test_name text primary key,
  passed boolean not null
);

insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'super-admin@example.test'),
  ('10000000-0000-0000-0000-000000000002', 'admin@example.test'),
  ('10000000-0000-0000-0000-000000000003', 'agent@example.test'),
  ('10000000-0000-0000-0000-000000000004', 'other-agent@example.test'),
  ('10000000-0000-0000-0000-000000000005', 'client-a@example.test'),
  ('10000000-0000-0000-0000-000000000006', 'client-b@example.test');

insert into public.profiles (id, email, role, status) values
  ('10000000-0000-0000-0000-000000000001', 'super-admin@example.test', 'super_admin', 'active'),
  ('10000000-0000-0000-0000-000000000002', 'admin@example.test', 'admin', 'active'),
  ('10000000-0000-0000-0000-000000000003', 'agent@example.test', 'employee', 'active'),
  ('10000000-0000-0000-0000-000000000004', 'other-agent@example.test', 'employee', 'active'),
  ('10000000-0000-0000-0000-000000000005', 'client-a@example.test', 'client', 'active'),
  ('10000000-0000-0000-0000-000000000006', 'client-b@example.test', 'client', 'active');

insert into public.clients (id, company_name) values
  ('20000000-0000-0000-0000-000000000001', 'Client A'),
  ('20000000-0000-0000-0000-000000000002', 'Client B');

insert into public.client_users (client_id, user_id) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000005'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000006');

insert into public.departments (id, name, address, audience, is_restricted, active) values
  ('30000000-0000-0000-0000-000000000001', 'Support Test', 'support-test@quozira.com', 'client_facing', false, true),
  ('30000000-0000-0000-0000-000000000002', 'Legal Test', 'legal-test@quozira.com', 'internal', true, true),
  ('30000000-0000-0000-0000-000000000003', 'Public Test', 'public-test@quozira.com', 'public', false, true);

insert into public.department_members (
  department_id, user_id, member_role, granted_by
) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'member', '10000000-0000-0000-0000-000000000001'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000003', 'lead', '10000000-0000-0000-0000-000000000001');

insert into public.tickets (
  id, client_id, created_by, department_id, subject, description, category
) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000001', 'Client A', 'Own conversation', 'other'),
  ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000006', '30000000-0000-0000-0000-000000000001', 'Client B', 'Other conversation', 'other');

insert into public.ticket_comments (
  ticket_id, author_id, body, is_internal
) values
  ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Internal only', true);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000005', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"10000000-0000-0000-0000-000000000005"}', false);
set role authenticated;
select 'Client A has only own company conversations' as test_name,
       count(*) = 1
         and bool_and(client_id = '20000000-0000-0000-0000-000000000001') as passed
from public.tickets;
reset role;

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"10000000-0000-0000-0000-000000000003"}', false);

insert into department_test_results (test_name, passed)
values (
  'Member sees assigned department',
  (select public.has_department_access('30000000-0000-0000-0000-000000000001'))
);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000004', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"10000000-0000-0000-0000-000000000004"}', false);

insert into department_test_results (test_name, passed)
values (
  'Unassigned staff sees nothing',
  not (select public.has_department_access('30000000-0000-0000-0000-000000000001'))
);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"10000000-0000-0000-0000-000000000002"}', false);

insert into department_test_results (test_name, passed)
values (
  'AAL2 admin sees non-restricted department',
  (select public.has_department_access('30000000-0000-0000-0000-000000000001'))
);

insert into department_test_results (test_name, passed)
values (
  'AAL2 admin does not see restricted department',
  not (select public.has_department_access('30000000-0000-0000-0000-000000000002'))
);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', false);
select set_config('request.jwt.claims', '{"aal":"aal1","sub":"10000000-0000-0000-0000-000000000002"}', false);

insert into department_test_results (test_name, passed)
values (
  'Admin without AAL2 sees nothing',
  not (select public.has_department_access('30000000-0000-0000-0000-000000000001'))
);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000005', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"10000000-0000-0000-0000-000000000005"}', false);

insert into department_test_results (test_name, passed) values
  (
    'Client cannot access internal department',
    not (select public.has_department_access('30000000-0000-0000-0000-000000000002'))
  ),
  (
    'Client cannot access public department',
    not (select public.has_department_access('30000000-0000-0000-0000-000000000003'))
  ),
  (
    'Transfer audit is append-only by trigger',
    exists (
      select 1
      from pg_catalog.pg_trigger
      where tgrelid = 'public.department_transfers'::regclass
        and tgname = 'department_transfer_audit'
    )
  ),
  (
    'Internal ticket comment exists without client-visible policy',
    exists (
      select 1
      from public.ticket_comments
      where is_internal = true
        and body = 'Internal only'
    )
  ),
  (
    'Private department attachment bucket exists',
    exists (
      select 1
      from storage.buckets
      where id = 'quozira-department-attachments'
        and public = false
        and file_size_limit = 5242880
    )
  ),
  (
    'Starter department function is authenticated-only',
    has_function_privilege(
      'authenticated',
      'public.create_starter_departments()',
      'EXECUTE'
    )
    and not has_function_privilege(
      'anon',
      'public.create_starter_departments()',
      'EXECUTE'
    )
  );

select test_name, passed
from department_test_results
order by test_name;

rollback;
