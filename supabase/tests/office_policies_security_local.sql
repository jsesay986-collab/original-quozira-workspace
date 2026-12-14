begin;

do $guard$
begin
  if coalesce(current_setting('office_policies.local_only_test', true), '') <> 'on' then
    raise exception 'This rollback-only office policies test is restricted to the local PGlite runner.';
  end if;
end;
$guard$;

create temporary table policy_test_results (
  test_name text primary key,
  passed boolean not null
);

grant select, insert on policy_test_results to authenticated;

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000001', 'policy-manager@example.test'),
  ('a0000000-0000-0000-0000-000000000002', 'policy-employee@example.test'),
  ('a0000000-0000-0000-0000-000000000003', 'policy-other@example.test');

insert into public.profiles (id, email, role, status) values
  ('a0000000-0000-0000-0000-000000000001', 'policy-manager@example.test', 'manager', 'active'),
  ('a0000000-0000-0000-0000-000000000002', 'policy-employee@example.test', 'employee', 'active'),
  ('a0000000-0000-0000-0000-000000000003', 'policy-other@example.test', 'employee', 'active');

-- Manager publishes a policy.
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"a0000000-0000-0000-0000-000000000001"}', false);
set role authenticated;

insert into public.office_policies (title, category, body, status)
values ('Expense policy', 'finance', 'Submit receipts within 30 days.', 'published');

insert into policy_test_results (test_name, passed)
select
  'Manager can publish a policy',
  exists (
    select 1 from public.office_policies
    where title = 'Expense policy'
      and status = 'published'
      and version = 1
      and created_by = 'a0000000-0000-0000-0000-000000000001'
  );

-- Employee cannot create a policy.
reset role;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"a0000000-0000-0000-0000-000000000002"}', false);
set role authenticated;

do $$
begin
  begin
    insert into public.office_policies (title, body)
    values ('Fake policy', 'Content');
    insert into policy_test_results (test_name, passed)
    values ('Employee cannot create a policy', false);
  exception when others then
    insert into policy_test_results (test_name, passed)
    values ('Employee cannot create a policy', true);
  end;
end;
$$;

-- Employee can read the published policy.
insert into policy_test_results (test_name, passed)
select
  'Staff can read published policies',
  exists (
    select 1 from public.office_policies where title = 'Expense policy'
  );

-- Employee acknowledges the policy.
insert into public.office_policy_acknowledgements (policy_id, policy_version)
select id, version from public.office_policies where title = 'Expense policy';

insert into policy_test_results (test_name, passed)
select
  'Employee can acknowledge a policy and is stamped as the reader',
  exists (
    select 1 from public.office_policy_acknowledgements a
    join public.office_policies p on p.id = a.policy_id
    where p.title = 'Expense policy'
      and a.profile_id = 'a0000000-0000-0000-0000-000000000002'
      and a.policy_version = 1
  );

-- Duplicate acknowledgement of the same version is rejected.
do $$
begin
  begin
    insert into public.office_policy_acknowledgements (policy_id, policy_version)
    select id, version from public.office_policies where title = 'Expense policy';
    insert into policy_test_results (test_name, passed)
    values ('Duplicate acknowledgement is rejected', false);
  exception when others then
    insert into policy_test_results (test_name, passed)
    values ('Duplicate acknowledgement is rejected', true);
  end;
end;
$$;

-- Employee sees only their own acknowledgement.
insert into policy_test_results (test_name, passed)
select
  'Employee sees only their own acknowledgements',
  (select count(*) from public.office_policy_acknowledgements) = 1;

-- Managers cannot edit a published policy's content; they must publish a new version.
reset role;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"a0000000-0000-0000-0000-000000000001"}', false);
set role authenticated;

do $$
begin
  begin
    update public.office_policies
    set body = 'Changed'
    where title = 'Expense policy' and version = 1;
    insert into policy_test_results (test_name, passed)
    values ('Published policy content is immutable', false);
  exception when others then
    insert into policy_test_results (test_name, passed)
    values ('Published policy content is immutable', true);
  end;
end;
$$;

-- Employees cannot even see the update affect rows (RLS hides them from updates);
-- verify the content is unchanged after their attempt.
reset role;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"a0000000-0000-0000-0000-000000000002"}', false);
set role authenticated;

update public.office_policies
set body = 'Changed'
where title = 'Expense policy' and version = 1;

insert into policy_test_results (test_name, passed)
select
  'Employee cannot edit a published policy',
  exists (
    select 1 from public.office_policies
    where title = 'Expense policy' and version = 1
      and body = 'Submit receipts within 30 days.'
  );

-- Employee cannot publish a draft policy for acknowledgement.
reset role;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"a0000000-0000-0000-0000-000000000001"}', false);

insert into public.office_policies (title, category, body, status)
values ('Draft handbook', 'hr', 'Work in progress.', 'draft');

-- Even a manager who can see the draft cannot acknowledge it.
do $$
begin
  begin
    insert into public.office_policy_acknowledgements (policy_id, policy_version)
    select id, version from public.office_policies where title = 'Draft handbook';
    insert into policy_test_results (test_name, passed)
    values ('Draft policies cannot be acknowledged', false);
  exception when others then
    insert into policy_test_results (test_name, passed)
    values ('Draft policies cannot be acknowledged', true);
  end;
end;
$$;

-- Employees cannot see draft policies at all.
reset role;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"a0000000-0000-0000-0000-000000000002"}', false);
set role authenticated;

insert into policy_test_results (test_name, passed)
select
  'Employees cannot see draft policies',
  not exists (
    select 1 from public.office_policies where title = 'Draft handbook'
  );

-- Manager publishes version 2 of the expense policy.
reset role;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"a0000000-0000-0000-0000-000000000001"}', false);
set role authenticated;

insert into public.office_policies (title, category, body, version, status)
values ('Expense policy', 'finance', 'Submit receipts within 14 days.', 2, 'published');

insert into policy_test_results (test_name, passed)
select
  'A new policy version can be published',
  exists (
    select 1 from public.office_policies
    where title = 'Expense policy' and version = 2 and status = 'published'
  );

reset role;

select test_name, passed
from policy_test_results
order by test_name;

rollback;
