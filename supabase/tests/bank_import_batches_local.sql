begin;

do $guard$
begin
  if coalesce(current_setting('bank_import.local_only_test', true), '') <> 'on' then
    raise exception 'This rollback-only bank import test is restricted to the local PGlite runner.';
  end if;
end;
$guard$;

create temporary table bank_import_test_results (
  test_name text primary key,
  passed boolean not null
);

grant select, insert on bank_import_test_results to authenticated;

insert into auth.users (id, email) values
  ('31000000-0000-0000-0000-000000000001', 'imp-super@example.test'),
  ('31000000-0000-0000-0000-000000000002', 'imp-view@example.test'),
  ('31000000-0000-0000-0000-000000000003', 'imp-full@example.test'),
  ('31000000-0000-0000-0000-000000000004', 'imp-employee@example.test');

insert into public.profiles (id, email, role, status) values
  ('31000000-0000-0000-0000-000000000001', 'imp-super@example.test', 'super_admin', 'active');

select set_config('request.jwt.claim.sub', '31000000-0000-0000-0000-000000000001', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"31000000-0000-0000-0000-000000000001"}', false);

insert into public.profiles (id, email, role, status) values
  ('31000000-0000-0000-0000-000000000002', 'imp-view@example.test', 'accountant', 'active'),
  ('31000000-0000-0000-0000-000000000003', 'imp-full@example.test', 'accountant', 'active'),
  ('31000000-0000-0000-0000-000000000004', 'imp-employee@example.test', 'employee', 'active');

update public.finance_access
set access_level = 'view'
where user_id = '31000000-0000-0000-0000-000000000002';

-- Full-access accountant creates account, batch and linked transactions.
select set_config('request.jwt.claim.sub', '31000000-0000-0000-0000-000000000003', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"31000000-0000-0000-0000-000000000003"}', false);
set role authenticated;

insert into public.bank_accounts (
  name, account_type, currency, opening_balance
) values (
  'Import Checking', 'checking', 'USD', 0
);

insert into public.bank_import_batches (
  bank_account_id, file_name, row_count, imported_by
)
select id, 'statement-jan.csv', 2, '31000000-0000-0000-0000-000000000003'
from public.bank_accounts where name = 'Import Checking';

insert into public.bank_transactions (
  bank_account_id, transaction_date, description, amount, category,
  import_batch_id, created_by, updated_by
)
select
  a.id, '2026-01-10', 'CSV row one', 100, 'other',
  b.id, '31000000-0000-0000-0000-000000000003',
  '31000000-0000-0000-0000-000000000003'
from public.bank_accounts a
cross join public.bank_import_batches b
where a.name = 'Import Checking' and b.file_name = 'statement-jan.csv';

insert into public.bank_transactions (
  bank_account_id, transaction_date, description, amount, category,
  import_batch_id, created_by, updated_by
)
select
  a.id, '2026-01-11', 'CSV row two', -25, 'bank_fee',
  b.id, '31000000-0000-0000-0000-000000000003',
  '31000000-0000-0000-0000-000000000003'
from public.bank_accounts a
cross join public.bank_import_batches b
where a.name = 'Import Checking' and b.file_name = 'statement-jan.csv';

insert into bank_import_test_results (test_name, passed)
select
  'Finance full user can create import batch',
  exists (
    select 1 from public.bank_import_batches
    where file_name = 'statement-jan.csv' and row_count = 2
  );

insert into bank_import_test_results (test_name, passed)
select
  'Batch links transactions',
  (
    select count(*) from public.bank_transactions t
    join public.bank_import_batches b on b.id = t.import_batch_id
    where b.file_name = 'statement-jan.csv'
  ) = 2;

insert into bank_import_test_results (test_name, passed)
select
  'Balance trigger includes imported rows',
  exists (
    select 1 from public.bank_accounts
    where name = 'Import Checking' and current_balance = 75
  );

insert into bank_import_test_results (test_name, passed)
select
  'Import batch writes audit event',
  exists (
    select 1 from public.audit_logs
    where action = 'finance.bank_import.created'
      and entity_type = 'bank_import_batch'
  );

reset role;

-- View-only accountant reads but cannot write.
select set_config('request.jwt.claim.sub', '31000000-0000-0000-0000-000000000002', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"31000000-0000-0000-0000-000000000002"}', false);
set role authenticated;

insert into bank_import_test_results (test_name, passed)
select
  'View-level accountant can read import batches',
  (select count(*) from public.bank_import_batches) >= 1;

do $$
begin
  begin
    insert into public.bank_import_batches (
      bank_account_id, file_name, row_count, imported_by
    )
    select id, 'forbidden.csv', 1, '31000000-0000-0000-0000-000000000002'
    from public.bank_accounts limit 1;
    insert into bank_import_test_results (test_name, passed)
    values ('View-level accountant cannot create import batches', false);
  exception when others then
    insert into bank_import_test_results (test_name, passed)
    values ('View-level accountant cannot create import batches', true);
  end;
end;
$$;

reset role;

-- Employee sees nothing.
select set_config('request.jwt.claim.sub', '31000000-0000-0000-0000-000000000004', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"31000000-0000-0000-0000-000000000004"}', false);
set role authenticated;

insert into bank_import_test_results (test_name, passed)
select
  'Employee sees no import batches',
  (select count(*) from public.bank_import_batches) = 0;

reset role;

insert into bank_import_test_results (test_name, passed)
select
  'RLS enabled on import batches',
  (select relrowsecurity from pg_catalog.pg_class
   where oid = 'public.bank_import_batches'::regclass);

insert into bank_import_test_results (test_name, passed)
select
  'No authenticated DELETE grants on batches',
  not has_table_privilege('authenticated', 'public.bank_import_batches', 'DELETE')
  and not has_table_privilege('authenticated', 'public.bank_import_batches', 'UPDATE');

select test_name, passed
from bank_import_test_results
order by test_name;

rollback;
