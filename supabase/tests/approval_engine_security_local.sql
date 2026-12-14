begin;

do $guard$
begin
  if coalesce(current_setting('approvals.local_only_test', true), '') <> 'on' then
    raise exception 'This rollback-only approval test is restricted to the local PGlite runner.';
  end if;
end;
$guard$;

create temporary table approval_test_results (
  test_name text primary key,
  passed boolean not null
);

grant select, insert on approval_test_results to authenticated;

insert into auth.users (id, email) values
  ('60000000-0000-0000-0000-000000000001', 'appr-super@example.test'),
  ('60000000-0000-0000-0000-000000000002', 'appr-admin@example.test'),
  ('60000000-0000-0000-0000-000000000003', 'appr-manager@example.test'),
  ('60000000-0000-0000-0000-000000000004', 'appr-employee@example.test'),
  ('60000000-0000-0000-0000-000000000005', 'appr-other@example.test'),
  ('60000000-0000-0000-0000-000000000006', 'appr-client@example.test');

insert into public.profiles (id, email, role, status) values
  ('60000000-0000-0000-0000-000000000001', 'appr-super@example.test', 'super_admin', 'active'),
  ('60000000-0000-0000-0000-000000000002', 'appr-admin@example.test', 'admin', 'active'),
  ('60000000-0000-0000-0000-000000000003', 'appr-manager@example.test', 'manager', 'active'),
  ('60000000-0000-0000-0000-000000000004', 'appr-employee@example.test', 'employee', 'active'),
  ('60000000-0000-0000-0000-000000000005', 'appr-other@example.test', 'employee', 'active'),
  ('60000000-0000-0000-0000-000000000006', 'appr-client@example.test', 'client', 'active');

insert into public.approval_rules (name, entity_type, min_amount, max_amount, approver_role, priority) values
  ('Small expenses', 'expense', null, 500, 'manager', 10),
  ('Large expenses', 'expense', 500, null, 'admin', 20);

-- Employee raises an approval request.
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000004', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"60000000-0000-0000-0000-000000000004"}', false);
set role authenticated;

insert into public.approval_requests (
  entity_type, entity_id, title, amount, currency, requested_by
) values (
  'expense', '70000000-0000-0000-0000-000000000001',
  'Client dinner expense', 320, 'USD',
  '60000000-0000-0000-0000-000000000004'
);

insert into approval_test_results (test_name, passed)
select
  'Employee can raise approval request',
  exists (
    select 1 from public.approval_requests
    where title = 'Client dinner expense'
      and status = 'pending'
      and requested_by = '60000000-0000-0000-0000-000000000004'
      and created_by = '60000000-0000-0000-0000-000000000004'
  );

do $$
begin
  begin
    insert into public.approval_requests (
      entity_type, entity_id, title, requested_by
    ) values (
      'expense', '70000000-0000-0000-0000-000000000001',
      'Duplicate pending request',
      '60000000-0000-0000-0000-000000000004'
    );
    insert into approval_test_results (test_name, passed)
    values ('Only one pending request per entity', false);
  exception when others then
    insert into approval_test_results (test_name, passed)
    values ('Only one pending request per entity', true);
  end;

  begin
    update public.approval_requests set status = 'approved'
    where title = 'Client dinner expense';
    insert into approval_test_results (test_name, passed)
    values ('Requester cannot self-approve', false);
  exception when others then
    insert into approval_test_results (test_name, passed)
    values ('Requester cannot self-approve', true);
  end;
end;
$$;

insert into approval_test_results (test_name, passed)
select
  'Rule matching respects amount ranges',
  exists (
    select 1 from public.find_approval_rule('expense', 320)
    where approver_role = 'manager' and rule_name = 'Small expenses'
  )
  and exists (
    select 1 from public.find_approval_rule('expense', 900)
    where approver_role = 'admin' and rule_name = 'Large expenses'
  );

-- A second employee cannot decide the request (RLS silently blocks).
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000005', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"60000000-0000-0000-0000-000000000005"}', false);

update public.approval_requests set status = 'approved'
where title = 'Client dinner expense';

reset role;

insert into approval_test_results (test_name, passed)
select
  'Non-approver cannot decide request',
  exists (
    select 1 from public.approval_requests
    where title = 'Client dinner expense'
      and status = 'pending'
      and decided_by is null
  );

-- Manager approves.
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000003', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"60000000-0000-0000-0000-000000000003"}', false);
set role authenticated;

update public.approval_requests
set status = 'approved', decision_note = 'Within policy'
where title = 'Client dinner expense';

insert into approval_test_results (test_name, passed)
select
  'Manager approval stamps decider',
  exists (
    select 1 from public.approval_requests
    where title = 'Client dinner expense'
      and status = 'approved'
      and decided_by = '60000000-0000-0000-0000-000000000003'
      and decided_at is not null
  );

-- Decided requests cannot be edited, even by approvers.
do $$
begin
  begin
    update public.approval_requests set title = 'Renamed'
    where title = 'Client dinner expense';
    insert into approval_test_results (test_name, passed)
    values ('Approved request cannot be edited', false);
  exception when others then
    insert into approval_test_results (test_name, passed)
    values ('Approved request cannot be edited', true);
  end;
end;
$$;

reset role;

-- Requester cancels their own pending request.
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000004', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"60000000-0000-0000-0000-000000000004"}', false);
set role authenticated;

insert into public.approval_requests (
  entity_type, entity_id, title, amount, requested_by
) values (
  'leave_request', '80000000-0000-0000-0000-000000000001',
  'Coverage approval', 0, '60000000-0000-0000-0000-000000000004'
);

update public.approval_requests
set status = 'cancelled'
where title = 'Coverage approval';

insert into approval_test_results (test_name, passed)
select
  'Requester can cancel own pending request',
  exists (
    select 1 from public.approval_requests
    where title = 'Coverage approval' and status = 'cancelled'
  );

reset role;

-- Audit check as superuser.
insert into approval_test_results (test_name, passed)
select
  'Approval decision writes audit event',
  exists (
    select 1 from public.audit_logs
    where action = 'approvals.request.status_changed'
      and new_data ->> 'status' = 'approved'
  );

-- Admin cannot create rules? Admin CAN (is_admin). Employee cannot.
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000004', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"60000000-0000-0000-0000-000000000004"}', false);
set role authenticated;

do $$
begin
  begin
    insert into public.approval_rules (name, entity_type)
    values ('Forbidden rule', 'expense');
    insert into approval_test_results (test_name, passed)
    values ('Employee cannot create approval rules', false);
  exception when others then
    insert into approval_test_results (test_name, passed)
    values ('Employee cannot create approval rules', true);
  end;
end;
$$;

reset role;

-- Client sees nothing.
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000006', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"60000000-0000-0000-0000-000000000006"}', false);
set role authenticated;

insert into approval_test_results (test_name, passed)
select
  'Client sees no approval requests',
  (select count(*) from public.approval_requests) = 0;

reset role;

insert into approval_test_results (test_name, passed)
select
  'No authenticated DELETE grants',
  not has_table_privilege('authenticated', 'public.approval_requests', 'DELETE')
  and not has_table_privilege('authenticated', 'public.approval_rules', 'DELETE');

insert into approval_test_results (test_name, passed)
select
  'RLS enabled on approval tables',
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.approval_requests'::regclass)
  and (select relrowsecurity from pg_catalog.pg_class where oid = 'public.approval_rules'::regclass);

select test_name, passed
from approval_test_results
order by test_name;

rollback;
