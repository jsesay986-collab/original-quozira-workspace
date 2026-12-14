begin;

do $guard$
begin
  if coalesce(current_setting('hr_lifecycle.local_only_test', true), '') <> 'on' then
    raise exception 'This rollback-only HR lifecycle test is restricted to the local PGlite runner.';
  end if;
end;
$guard$;

create temporary table lifecycle_test_results (
  test_name text primary key,
  passed boolean not null
);

grant select, insert on lifecycle_test_results to authenticated;

insert into auth.users (id, email) values
  ('60000000-0000-0000-0000-000000000001', 'life-manager@example.test'),
  ('60000000-0000-0000-0000-000000000002', 'life-employee@example.test'),
  ('60000000-0000-0000-0000-000000000003', 'life-reviewer@example.test'),
  ('60000000-0000-0000-0000-000000000004', 'life-client@example.test');

insert into public.profiles (id, email, role, status) values
  ('60000000-0000-0000-0000-000000000001', 'life-manager@example.test', 'manager', 'active'),
  ('60000000-0000-0000-0000-000000000002', 'life-employee@example.test', 'employee', 'active'),
  ('60000000-0000-0000-0000-000000000003', 'life-reviewer@example.test', 'manager', 'active'),
  ('60000000-0000-0000-0000-000000000004', 'life-client@example.test', 'client', 'active');

-- Manager creates a job opening and moves it to open.
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000001', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"60000000-0000-0000-0000-000000000001"}', false);
set role authenticated;

insert into public.hr_job_openings (title, department, status, opened_at)
values ('Senior Accountant', 'Finance', 'open', '2026-01-10');

insert into lifecycle_test_results (test_name, passed)
select
  'Manager can create and open a job opening',
  exists (
    select 1 from public.hr_job_openings
    where title = 'Senior Accountant' and status = 'open'
  );

do $$
begin
  begin
    insert into public.hr_job_openings (title, status)
    values ('Forbidden Role', 'open');
    insert into lifecycle_test_results (test_name, passed)
    values ('Open status requires opened_at', false);
  exception when others then
    insert into lifecycle_test_results (test_name, passed)
    values ('Open status requires opened_at', true);
  end;
end;
$$;

insert into public.hr_candidates (
  job_opening_id, full_name, email, position, source
)
select id, 'Ada Candidate', 'ada@example.test', 'Senior Accountant', 'Referral'
from public.hr_job_openings where title = 'Senior Accountant';

insert into lifecycle_test_results (test_name, passed)
select
  'Manager can add a candidate',
  exists (
    select 1 from public.hr_candidates
    where full_name = 'Ada Candidate' and stage = 'applied'
      and created_by = '60000000-0000-0000-0000-000000000001'
  );

update public.hr_candidates
set stage = 'screening'
where full_name = 'Ada Candidate';

update public.hr_candidates
set stage = 'interview'
where full_name = 'Ada Candidate';

insert into lifecycle_test_results (test_name, passed)
select
  'Candidate progresses through stages',
  exists (
    select 1 from public.hr_candidates
    where full_name = 'Ada Candidate' and stage = 'interview'
  );

do $$
begin
  begin
    update public.hr_candidates set stage = 'hired'
    where full_name = 'Ada Candidate';
    insert into lifecycle_test_results (test_name, passed)
    values ('Hired requires employee link', false);
  exception when others then
    insert into lifecycle_test_results (test_name, passed)
    values ('Hired requires employee link', true);
  end;

  begin
    update public.hr_candidates set stage = 'rejected'
    where full_name = 'Ada Candidate';
    insert into lifecycle_test_results (test_name, passed)
    values ('Rejected requires stage note', false);
  exception when others then
    insert into lifecycle_test_results (test_name, passed)
    values ('Rejected requires stage note', true);
  end;
end;
$$;

update public.hr_candidates
set stage = 'hired',
    employee_id = '60000000-0000-0000-0000-000000000002',
    stage_note = 'Offer accepted'
where full_name = 'Ada Candidate';

insert into lifecycle_test_results (test_name, passed)
select
  'Candidate can be marked hired with employee link',
  exists (
    select 1 from public.hr_candidates
    where full_name = 'Ada Candidate'
      and stage = 'hired'
      and employee_id = '60000000-0000-0000-0000-000000000002'
  );

do $$
begin
  begin
    update public.hr_candidates set stage = 'interview'
    where full_name = 'Ada Candidate';
    insert into lifecycle_test_results (test_name, passed)
    values ('Final candidate stage is immutable', false);
  exception when others then
    insert into lifecycle_test_results (test_name, passed)
    values ('Final candidate stage is immutable', true);
  end;
end;
$$;

-- Onboarding: seed template for the new hire, employee ticks items.
select public.hr_start_onboarding('60000000-0000-0000-0000-000000000002');

insert into lifecycle_test_results (test_name, passed)
select
  'Onboarding seeds template items',
  (select count(*) from public.hr_onboarding_items
   where employee_id = '60000000-0000-0000-0000-000000000002') = 8;

select public.hr_start_onboarding('60000000-0000-0000-0000-000000000002');

insert into lifecycle_test_results (test_name, passed)
select
  'Onboarding seeding is idempotent',
  (select count(*) from public.hr_onboarding_items
   where employee_id = '60000000-0000-0000-0000-000000000002') = 8;

reset role;

-- Employee completes own onboarding item.
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000002', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"60000000-0000-0000-0000-000000000002"}', false);
set role authenticated;

update public.hr_onboarding_items
set is_done = true
where employee_id = '60000000-0000-0000-0000-000000000002'
  and label = 'Read employee handbook';

insert into lifecycle_test_results (test_name, passed)
select
  'Employee completes own onboarding item',
  exists (
    select 1 from public.hr_onboarding_items
    where employee_id = '60000000-0000-0000-0000-000000000002'
      and label = 'Read employee handbook'
      and is_done
      and completed_by = '60000000-0000-0000-0000-000000000002'
  );

do $$
begin
  begin
    perform public.hr_start_onboarding('60000000-0000-0000-0000-000000000003');
    insert into lifecycle_test_results (test_name, passed)
    values ('Employee cannot onboard others', false);
  exception when others then
    insert into lifecycle_test_results (test_name, passed)
    values ('Employee cannot onboard others', true);
  end;
end;
$$;

-- Performance reviews.
do $$
begin
  begin
    insert into public.hr_performance_reviews (
      employee_id, reviewer_id, review_period
    ) values (
      '60000000-0000-0000-0000-000000000002',
      '60000000-0000-0000-0000-000000000002',
      '2026 Q1'
    );
    insert into lifecycle_test_results (test_name, passed)
    values ('Cannot review yourself', false);
  exception when others then
    insert into lifecycle_test_results (test_name, passed)
    values ('Cannot review yourself', true);
  end;
end;
$$;

reset role;

select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000003', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"60000000-0000-0000-0000-000000000003"}', false);
set role authenticated;

insert into public.hr_performance_reviews (
  employee_id, reviewer_id, review_period, goals
)
values (
  '60000000-0000-0000-0000-000000000002',
  '60000000-0000-0000-0000-000000000003',
  '2026 Q1',
  'Improve reporting speed'
);

insert into lifecycle_test_results (test_name, passed)
select
  'Reviewer can create a draft review',
  exists (
    select 1 from public.hr_performance_reviews
    where employee_id = '60000000-0000-0000-0000-000000000002'
      and status = 'draft'
  );

do $$
begin
  begin
    update public.hr_performance_reviews set status = 'submitted'
    where review_period = '2026 Q1';
    insert into lifecycle_test_results (test_name, passed)
    values ('Submit requires rating', false);
  exception when others then
    insert into lifecycle_test_results (test_name, passed)
    values ('Submit requires rating', true);
  end;
end;
$$;

update public.hr_performance_reviews
set rating = 4, strengths = 'Reliable', improvements = 'Delegation'
where review_period = '2026 Q1';

update public.hr_performance_reviews
set status = 'submitted'
where review_period = '2026 Q1';

insert into lifecycle_test_results (test_name, passed)
select
  'Review submits with rating and timestamp',
  exists (
    select 1 from public.hr_performance_reviews
    where review_period = '2026 Q1'
      and status = 'submitted'
      and rating = 4
      and submitted_at is not null
  );

reset role;

-- Employee acknowledges the review.
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000002', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"60000000-0000-0000-0000-000000000002"}', false);
set role authenticated;

update public.hr_performance_reviews
set status = 'acknowledged'
where review_period = '2026 Q1';

insert into lifecycle_test_results (test_name, passed)
select
  'Employee acknowledges submitted review',
  exists (
    select 1 from public.hr_performance_reviews
    where review_period = '2026 Q1'
      and status = 'acknowledged'
      and acknowledged_at is not null
  );

do $$
begin
  begin
    update public.hr_performance_reviews
    set status = 'submitted'
    where review_period = '2026 Q1';
    insert into lifecycle_test_results (test_name, passed)
    values ('Acknowledged review cannot regress', false);
  exception when others then
    insert into lifecycle_test_results (test_name, passed)
    values ('Acknowledged review cannot regress', true);
  end;
end;
$$;

reset role;

-- Client sees nothing.
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000004', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"60000000-0000-0000-0000-000000000004"}', false);
set role authenticated;

insert into lifecycle_test_results (test_name, passed)
select
  'Client sees no HR lifecycle data',
  (select count(*) from public.hr_job_openings) = 0
  and (select count(*) from public.hr_candidates) = 0
  and (select count(*) from public.hr_onboarding_items) = 0
  and (select count(*) from public.hr_performance_reviews) = 0;

reset role;

insert into lifecycle_test_results (test_name, passed)
select
  'Lifecycle changes write audit events',
  exists (
    select 1 from public.audit_logs
    where action like 'hr.lifecycle.%'
  );

insert into lifecycle_test_results (test_name, passed)
select
  'RLS enabled on HR lifecycle tables',
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.hr_job_openings'::regclass)
  and (select relrowsecurity from pg_catalog.pg_class where oid = 'public.hr_candidates'::regclass)
  and (select relrowsecurity from pg_catalog.pg_class where oid = 'public.hr_onboarding_items'::regclass)
  and (select relrowsecurity from pg_catalog.pg_class where oid = 'public.hr_performance_reviews'::regclass);

select test_name, passed
from lifecycle_test_results
order by test_name;

rollback;
