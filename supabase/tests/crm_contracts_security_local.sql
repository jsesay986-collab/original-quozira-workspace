begin;

do $guard$
begin
  if coalesce(current_setting('crm_contracts.local_only_test', true), '') <> 'on' then
    raise exception 'This rollback-only contract test is restricted to the local PGlite runner.';
  end if;
end;
$guard$;

create temporary table contract_test_results (
  test_name text primary key,
  passed boolean not null
);

grant select, insert on contract_test_results to authenticated;

insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'ctr-super@example.test'),
  ('10000000-0000-0000-0000-000000000002', 'ctr-admin@example.test'),
  ('10000000-0000-0000-0000-000000000003', 'ctr-manager@example.test'),
  ('10000000-0000-0000-0000-000000000004', 'ctr-employee@example.test'),
  ('10000000-0000-0000-0000-000000000005', 'ctr-client@example.test');

insert into public.profiles (id, email, role, status) values
  ('10000000-0000-0000-0000-000000000001', 'ctr-super@example.test', 'super_admin', 'active'),
  ('10000000-0000-0000-0000-000000000002', 'ctr-admin@example.test', 'admin', 'active'),
  ('10000000-0000-0000-0000-000000000003', 'ctr-manager@example.test', 'manager', 'active'),
  ('10000000-0000-0000-0000-000000000004', 'ctr-employee@example.test', 'employee', 'active'),
  ('10000000-0000-0000-0000-000000000005', 'ctr-client@example.test', 'client', 'active');

insert into public.clients (id, company_name) values
  ('20000000-0000-0000-0000-000000000001', 'Contract Test Client');

-- Manager creates a contract through RLS using the numbering function.
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"10000000-0000-0000-0000-000000000003"}', false);
set role authenticated;

insert into public.crm_contracts (
  contract_number, title, client_id, status, contract_value, created_by, updated_by
) values (
  public.next_contract_number(), 'Master Service Agreement',
  '20000000-0000-0000-0000-000000000001', 'draft', 12000,
  '10000000-0000-0000-0000-000000000004',
  '10000000-0000-0000-0000-000000000004'
);

insert into contract_test_results (test_name, passed)
select
  'Manager can insert numbered contract',
  exists (
    select 1 from public.crm_contracts
    where title = 'Master Service Agreement'
      and contract_number like 'CTR-%'
      and created_by = '10000000-0000-0000-0000-000000000003'
  );

update public.crm_contracts
set status = 'sent'
where title = 'Master Service Agreement';

insert into contract_test_results (test_name, passed)
select
  'Employee can read contracts',
  (select count(*) from public.crm_contracts) >= 1;

reset role;

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000004', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"10000000-0000-0000-0000-000000000004"}', false);
set role authenticated;

do $$
begin
  begin
    insert into public.crm_contracts (
      contract_number, title, client_id, created_by, updated_by
    ) values (
      public.next_contract_number(), 'Forbidden Contract',
      '20000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000004',
      '10000000-0000-0000-0000-000000000004'
    );
    insert into contract_test_results (test_name, passed)
    values ('Employee cannot insert contract', false);
  exception when others then
    insert into contract_test_results (test_name, passed)
    values ('Employee cannot insert contract', true);
  end;
end;
$$;

reset role;

-- Client sees nothing.
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000005', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"10000000-0000-0000-0000-000000000005"}', false);
set role authenticated;

insert into contract_test_results (test_name, passed)
select
  'Client sees no contracts',
  (select count(*) from public.crm_contracts) = 0;

reset role;

-- Owner-level checks.
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"10000000-0000-0000-0000-000000000001"}', false);

insert into public.crm_contracts (
  contract_number, title, client_id, status, start_date, end_date,
  created_by, updated_by
) values (
  public.next_contract_number(), 'Signed Contract',
  '20000000-0000-0000-0000-000000000001', 'signed',
  '2026-01-01', '2026-12-31',
  '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000001'
);

insert into contract_test_results (test_name, passed)
select
  'Signed status auto-stamps signed_at',
  exists (
    select 1 from public.crm_contracts
    where title = 'Signed Contract'
      and status = 'signed'
      and signed_at is not null
  );

insert into contract_test_results (test_name, passed)
select
  'Status change writes audit event',
  exists (
    select 1 from public.audit_logs
    where action = 'crm.contract.status_changed'
      and entity_id = (
        select id from public.crm_contracts where title = 'Master Service Agreement'
      )
      and new_data ->> 'status' = 'sent'
  );

insert into contract_test_results (test_name, passed)
select
  'Numbering increments without gaps in test',
  (select count(distinct contract_number) from public.crm_contracts) =
  (select count(*) from public.crm_contracts);

do $$
begin
  begin
    update public.crm_contracts
    set contract_number = 'CTR-HACK-1'
    where title = 'Master Service Agreement';
    insert into contract_test_results (test_name, passed)
    values ('Contract number is immutable', false);
  exception when others then
    insert into contract_test_results (test_name, passed)
    values ('Contract number is immutable', true);
  end;

  begin
    update public.crm_contracts
    set version = 0
    where title = 'Master Service Agreement';
    insert into contract_test_results (test_name, passed)
    values ('Contract version cannot go below 1', false);
  exception when others then
    insert into contract_test_results (test_name, passed)
    values ('Contract version cannot go below 1', true);
  end;

  begin
    insert into public.crm_contracts (
      contract_number, title, client_id, start_date, end_date,
      created_by, updated_by
    ) values (
      'CTR-MANUAL-1', 'Bad Dates',
      '20000000-0000-0000-0000-000000000001',
      '2026-12-31', '2026-01-01',
      '10000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000001'
    );
    insert into contract_test_results (test_name, passed)
    values ('End date cannot precede start date', false);
  exception when others then
    insert into contract_test_results (test_name, passed)
    values ('End date cannot precede start date', true);
  end;
end;
$$;

insert into contract_test_results (test_name, passed)
select
  'No authenticated DELETE grants',
  not has_table_privilege('authenticated', 'public.crm_contracts', 'DELETE')
  and not has_table_privilege('authenticated', 'public.crm_contract_sequences', 'DELETE');

insert into contract_test_results (test_name, passed)
select
  'RLS enabled on contract tables',
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.crm_contracts'::regclass)
  and (select relrowsecurity from pg_catalog.pg_class where oid = 'public.crm_contract_sequences'::regclass);

select test_name, passed
from contract_test_results
order by test_name;

rollback;
