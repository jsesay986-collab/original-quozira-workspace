begin;

do $guard$
begin
  if coalesce(current_setting('crm_pipeline.local_only_test', true), '') <> 'on' then
    raise exception 'This rollback-only CRM test is restricted to the local PGlite runner.';
  end if;
end;
$guard$;

create temporary table crm_test_results (
  test_name text primary key,
  passed boolean not null
);

grant select, insert on crm_test_results to authenticated;

insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'crm-super@example.test'),
  ('10000000-0000-0000-0000-000000000002', 'crm-admin@example.test'),
  ('10000000-0000-0000-0000-000000000003', 'crm-manager@example.test'),
  ('10000000-0000-0000-0000-000000000004', 'crm-employee@example.test'),
  ('10000000-0000-0000-0000-000000000005', 'crm-client@example.test');

insert into public.profiles (id, email, role, status) values
  ('10000000-0000-0000-0000-000000000001', 'crm-super@example.test', 'super_admin', 'active'),
  ('10000000-0000-0000-0000-000000000002', 'crm-admin@example.test', 'admin', 'active'),
  ('10000000-0000-0000-0000-000000000003', 'crm-manager@example.test', 'manager', 'active'),
  ('10000000-0000-0000-0000-000000000004', 'crm-employee@example.test', 'employee', 'active'),
  ('10000000-0000-0000-0000-000000000005', 'crm-client@example.test', 'client', 'active');

insert into public.clients (id, company_name) values
  ('20000000-0000-0000-0000-000000000001', 'CRM Test Client');

insert into public.crm_leads (
  id, company_name, contact_name, email, status, created_by, updated_by
) values
  ('30000000-0000-0000-0000-000000000001', 'Seeded Lead Co', 'Seed Contact', 'seed@example.test', 'new', '10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001');

insert into public.crm_opportunities (
  id, name, lead_id, stage, created_by, updated_by
) values
  ('40000000-0000-0000-0000-000000000001', 'Seeded Deal', '30000000-0000-0000-0000-000000000001', 'qualified', '10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001');

-- Manager can create CRM records through RLS.
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"10000000-0000-0000-0000-000000000003"}', false);
set role authenticated;

insert into public.crm_leads (
  company_name, contact_name, email, source, assigned_to, created_by, updated_by
) values (
  'Manager Created Lead', 'Manager Contact', 'manager-lead@example.test',
  'referral', '10000000-0000-0000-0000-000000000004',
  '10000000-0000-0000-0000-000000000004',
  '10000000-0000-0000-0000-000000000004'
);

insert into crm_test_results (test_name, passed)
select
  'Manager can insert lead',
  exists (
    select 1 from public.crm_leads
    where company_name = 'Manager Created Lead'
      and created_by = '10000000-0000-0000-0000-000000000003'
  );

insert into public.crm_opportunities (
  name, lead_id, stage, expected_value, probability, created_by, updated_by
) values (
  'Manager Created Deal', '30000000-0000-0000-0000-000000000001',
  'proposal', 5000, 40,
  '10000000-0000-0000-0000-000000000004',
  '10000000-0000-0000-0000-000000000004'
);

insert into crm_test_results (test_name, passed)
select
  'Manager can insert opportunity',
  exists (
    select 1 from public.crm_opportunities
    where name = 'Manager Created Deal'
      and created_by = '10000000-0000-0000-0000-000000000003'
  );

update public.crm_opportunities
set stage = 'negotiation'
where id = '40000000-0000-0000-0000-000000000001';

update public.crm_leads
set status = 'contacted'
where company_name = 'Manager Created Lead';

reset role;

-- Employee is read-only on leads/opportunities but can log activities.
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000004', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"10000000-0000-0000-0000-000000000004"}', false);
set role authenticated;

insert into crm_test_results (test_name, passed)
select
  'Employee can read leads',
  (select count(*) from public.crm_leads) >= 2
  and (select count(*) from public.crm_opportunities) >= 2;

do $$
begin
  begin
    insert into public.crm_leads (
      company_name, created_by, updated_by
    ) values (
      'Employee Forbidden Lead',
      '10000000-0000-0000-0000-000000000004',
      '10000000-0000-0000-0000-000000000004'
    );
    insert into crm_test_results (test_name, passed)
    values ('Employee cannot insert lead', false);
  exception when others then
    insert into crm_test_results (test_name, passed)
    values ('Employee cannot insert lead', true);
  end;
end;
$$;

insert into public.crm_activities (
  lead_id, activity_type, subject, body, created_by
) values (
  '30000000-0000-0000-0000-000000000001', 'call', 'Discovery call',
  'Spoke about service scope.', '10000000-0000-0000-0000-000000000004'
);

insert into crm_test_results (test_name, passed)
select
  'Employee can log activity',
  exists (
    select 1 from public.crm_activities
    where subject = 'Discovery call'
      and created_by = '10000000-0000-0000-0000-000000000004'
  );

reset role;

-- Client role sees no CRM data at all.
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000005', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"10000000-0000-0000-0000-000000000005"}', false);
set role authenticated;

insert into crm_test_results (test_name, passed)
select
  'Client sees no CRM records',
  (select count(*) from public.crm_leads) = 0
  and (select count(*) from public.crm_opportunities) = 0
  and (select count(*) from public.crm_activities) = 0;

reset role;

-- Constraint and guard checks run as the table owner.
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"10000000-0000-0000-0000-000000000001"}', false);

do $$
begin
  begin
    insert into public.crm_leads (
      company_name, status, created_by, updated_by
    ) values (
      'Won Without Client', 'won',
      '10000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000001'
    );
    insert into crm_test_results (test_name, passed)
    values ('Won lead requires converted client', false);
  exception when others then
    insert into crm_test_results (test_name, passed)
    values ('Won lead requires converted client', true);
  end;

  begin
    insert into public.crm_leads (
      company_name, status, lost_reason, created_by, updated_by
    ) values (
      'Lost Without Reason', 'lost', null,
      '10000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000001'
    );
    insert into crm_test_results (test_name, passed)
    values ('Lost lead requires reason', false);
  exception when others then
    insert into crm_test_results (test_name, passed)
    values ('Lost lead requires reason', true);
  end;

  begin
    insert into public.crm_opportunities (
      name, stage, created_by, updated_by
    ) values (
      'Lost Deal No Reason', 'lost',
      '10000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000001'
    );
    insert into crm_test_results (test_name, passed)
    values ('Lost opportunity requires reason', false);
  exception when others then
    insert into crm_test_results (test_name, passed)
    values ('Lost opportunity requires reason', true);
  end;

  begin
    insert into public.crm_leads (
      company_name, assigned_to, created_by, updated_by
    ) values (
      'Bad Assignee Lead', '10000000-0000-0000-0000-000000000005',
      '10000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000001'
    );
    insert into crm_test_results (test_name, passed)
    values ('Assignee must be active staff', false);
  exception when others then
    insert into crm_test_results (test_name, passed)
    values ('Assignee must be active staff', true);
  end;

  begin
    insert into public.crm_activities (
      activity_type, subject, created_by
    ) values (
      'note', 'Orphan activity',
      '10000000-0000-0000-0000-000000000001'
    );
    insert into crm_test_results (test_name, passed)
    values ('Activity requires a record link', false);
  exception when others then
    insert into crm_test_results (test_name, passed)
    values ('Activity requires a record link', true);
  end;
end;
$$;

insert into crm_test_results (test_name, passed)
select
  'No authenticated DELETE grants',
  not has_table_privilege('authenticated', 'public.crm_leads', 'DELETE')
  and not has_table_privilege('authenticated', 'public.crm_opportunities', 'DELETE')
  and not has_table_privilege('authenticated', 'public.crm_activities', 'DELETE');

insert into crm_test_results (test_name, passed)
select
  'RLS enabled on all CRM tables',
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.crm_leads'::regclass)
  and (select relrowsecurity from pg_catalog.pg_class where oid = 'public.crm_opportunities'::regclass)
  and (select relrowsecurity from pg_catalog.pg_class where oid = 'public.crm_activities'::regclass);

insert into crm_test_results (test_name, passed)
select
  'can_manage_crm is staff-gated',
  has_function_privilege('authenticated', 'public.can_manage_crm()', 'EXECUTE')
  and not has_function_privilege('anon', 'public.can_manage_crm()', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.can_manage_crm()', 'EXECUTE');

insert into crm_test_results (test_name, passed)
select
  'Stage change writes audit event',
  exists (
    select 1 from public.audit_logs
    where action = 'crm.opportunity.stage_changed'
      and entity_id = '40000000-0000-0000-0000-000000000001'
      and new_data ->> 'stage' = 'negotiation'
  );

insert into crm_test_results (test_name, passed)
select
  'Lead status change writes audit event',
  exists (
    select 1 from public.audit_logs
    where action = 'crm.lead.status_changed'
      and new_data ->> 'status' = 'contacted'
  );

insert into crm_test_results (test_name, passed)
select
  'Authorship guard stamps creator',
  exists (
    select 1 from public.crm_leads
    where company_name = 'Manager Created Lead'
      and created_by = '10000000-0000-0000-0000-000000000003'
      and updated_by = '10000000-0000-0000-0000-000000000003'
  );

select test_name, passed
from crm_test_results
order by test_name;

rollback;
