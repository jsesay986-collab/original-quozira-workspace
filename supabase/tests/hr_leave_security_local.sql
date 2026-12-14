begin;

do $guard$
begin
  if coalesce(current_setting('hr_leave.local_only_test', true), '') <> 'on' then
    raise exception 'This rollback-only leave test is restricted to the local PGlite runner.';
  end if;
end;
$guard$;

create temporary table leave_test_results (
  test_name text primary key,
  passed boolean not null
);

grant select, insert on leave_test_results to authenticated;

insert into auth.users (id, email) values
  ('50000000-0000-0000-0000-000000000001', 'leave-super@example.test'),
  ('50000000-0000-0000-0000-000000000002', 'leave-manager@example.test'),
  ('50000000-0000-0000-0000-000000000003', 'leave-employee@example.test'),
  ('50000000-0000-0000-0000-000000000004', 'leave-other@example.test'),
  ('50000000-0000-0000-0000-000000000005', 'leave-client@example.test');

insert into public.profiles (id, email, role, status) values
  ('50000000-0000-0000-0000-000000000001', 'leave-super@example.test', 'super_admin', 'active'),
  ('50000000-0000-0000-0000-000000000002', 'leave-manager@example.test', 'manager', 'active'),
  ('50000000-0000-0000-0000-000000000003', 'leave-employee@example.test', 'employee', 'active'),
  ('50000000-0000-0000-0000-000000000004', 'leave-other@example.test', 'employee', 'active'),
  ('50000000-0000-0000-0000-000000000005', 'leave-client@example.test', 'client', 'active');

-- Employee requests their own leave.
select set_config('request.jwt.claim.sub', '50000000-0000-0000-0000-000000000003', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"50000000-0000-0000-0000-000000000003"}', false);
set role authenticated;

insert into public.leave_requests (
  employee_id, leave_type_id, start_date, end_date, days, reason
)
select
  '50000000-0000-0000-0000-000000000003',
  id, '2026-03-02', '2026-03-06', 5, 'Family trip'
from public.leave_types where name = 'Annual Leave';

insert into leave_test_results (test_name, passed)
select
  'Employee can request own leave',
  exists (
    select 1 from public.leave_requests
    where employee_id = '50000000-0000-0000-0000-000000000003'
      and status = 'pending'
      and created_by = '50000000-0000-0000-0000-000000000003'
  );

do $$
begin
  begin
    insert into public.leave_requests (
      employee_id, leave_type_id, start_date, end_date, days
    )
    select
      '50000000-0000-0000-0000-000000000003',
      id, '2026-03-05', '2026-03-09', 5
    from public.leave_types where name = 'Sick Leave';
    insert into leave_test_results (test_name, passed)
    values ('Overlapping leave is rejected', false);
  exception when others then
    insert into leave_test_results (test_name, passed)
    values ('Overlapping leave is rejected', true);
  end;

  begin
    insert into public.leave_requests (
      employee_id, leave_type_id, start_date, end_date, days
    )
    select
      '50000000-0000-0000-0000-000000000004',
      id, '2026-04-01', '2026-04-02', 2
    from public.leave_types where name = 'Annual Leave';
    insert into leave_test_results (test_name, passed)
    values ('Employee cannot request leave for others', false);
  exception when others then
    insert into leave_test_results (test_name, passed)
    values ('Employee cannot request leave for others', true);
  end;

  begin
    update public.leave_requests set status = 'approved'
    where employee_id = '50000000-0000-0000-0000-000000000003';
    insert into leave_test_results (test_name, passed)
    values ('Employee cannot self-approve leave', false);
  exception when others then
    insert into leave_test_results (test_name, passed)
    values ('Employee cannot self-approve leave', true);
  end;
end;
$$;

insert into leave_test_results (test_name, passed)
select
  'Employee can read own leave usage',
  exists (
    select 1 from public.hr_leave_usage(
      '50000000-0000-0000-0000-000000000003', 2026
    )
    where leave_type_name = 'Annual Leave' and entitled_days = 20
  );

do $$
begin
  begin
    perform * from public.hr_leave_usage(
      '50000000-0000-0000-0000-000000000004', 2026
    );
    insert into leave_test_results (test_name, passed)
    values ('Employee cannot read others leave usage', false);
  exception when others then
    insert into leave_test_results (test_name, passed)
    values ('Employee cannot read others leave usage', true);
  end;
end;
$$;

reset role;

-- Manager approves the request.
select set_config('request.jwt.claim.sub', '50000000-0000-0000-0000-000000000002', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"50000000-0000-0000-0000-000000000002"}', false);
set role authenticated;

update public.leave_requests
set status = 'approved', review_note = 'Enjoy your trip'
where employee_id = '50000000-0000-0000-0000-000000000003';

insert into leave_test_results (test_name, passed)
select
  'Manager approval stamps reviewer',
  exists (
    select 1 from public.leave_requests
    where employee_id = '50000000-0000-0000-0000-000000000003'
      and status = 'approved'
      and reviewed_by = '50000000-0000-0000-0000-000000000002'
      and reviewed_at is not null
  );

insert into leave_test_results (test_name, passed)
select
  'Approved days count toward usage',
  exists (
    select 1 from public.hr_leave_usage(
      '50000000-0000-0000-0000-000000000003', 2026
    )
    where leave_type_name = 'Annual Leave'
      and used_days = 5
      and remaining_days = 15
  );

-- Manager creates a request on behalf of the other employee, then employee cancels own pending.
insert into public.leave_requests (
  employee_id, leave_type_id, start_date, end_date, days
)
select
  '50000000-0000-0000-0000-000000000004',
  id, '2026-05-04', '2026-05-05', 2
from public.leave_types where name = 'Sick Leave';

reset role;

select set_config('request.jwt.claim.sub', '50000000-0000-0000-0000-000000000004', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"50000000-0000-0000-0000-000000000004"}', false);
set role authenticated;

update public.leave_requests
set status = 'cancelled'
where employee_id = '50000000-0000-0000-0000-000000000004'
  and status = 'pending';

insert into leave_test_results (test_name, passed)
select
  'Employee can cancel own pending leave',
  exists (
    select 1 from public.leave_requests
    where employee_id = '50000000-0000-0000-0000-000000000004'
      and status = 'cancelled'
  );

reset role;

-- Employee cannot edit an approved request.
select set_config('request.jwt.claim.sub', '50000000-0000-0000-0000-000000000003', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"50000000-0000-0000-0000-000000000003"}', false);
set role authenticated;

do $$
begin
  begin
    update public.leave_requests set days = 1
    where employee_id = '50000000-0000-0000-0000-000000000003'
      and status = 'approved';
    insert into leave_test_results (test_name, passed)
    values ('Approved leave cannot be edited by employee', false);
  exception when others then
    insert into leave_test_results (test_name, passed)
    values ('Approved leave cannot be edited by employee', true);
  end;
end;
$$;

reset role;

insert into leave_test_results (test_name, passed)
select
  'Approval writes audit event',
  exists (
    select 1 from public.audit_logs
    where action = 'hr.leave.status_changed'
      and new_data ->> 'status' = 'approved'
  );

-- Client sees nothing.
select set_config('request.jwt.claim.sub', '50000000-0000-0000-0000-000000000005', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"50000000-0000-0000-0000-000000000005"}', false);
set role authenticated;

insert into leave_test_results (test_name, passed)
select
  'Client sees no leave requests',
  (select count(*) from public.leave_requests) = 0;

reset role;

insert into leave_test_results (test_name, passed)
select
  'No authenticated DELETE grants',
  not has_table_privilege('authenticated', 'public.leave_types', 'DELETE')
  and not has_table_privilege('authenticated', 'public.leave_requests', 'DELETE');

insert into leave_test_results (test_name, passed)
select
  'RLS enabled on leave tables',
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.leave_types'::regclass)
  and (select relrowsecurity from pg_catalog.pg_class where oid = 'public.leave_requests'::regclass);

select test_name, passed
from leave_test_results
order by test_name;

rollback;
