begin;

do $guard$
begin
  if coalesce(current_setting('bank_ar.local_only_test', true), '') <> 'on' then
    raise exception 'This rollback-only bank test is restricted to the local PGlite runner.';
  end if;
end;
$guard$;

create temporary table bank_test_results (
  test_name text primary key,
  passed boolean not null
);

grant select, insert on bank_test_results to authenticated;

insert into auth.users (id, email) values
  ('30000000-0000-0000-0000-000000000001', 'bank-super@example.test'),
  ('30000000-0000-0000-0000-000000000002', 'bank-view@example.test'),
  ('30000000-0000-0000-0000-000000000003', 'bank-full@example.test'),
  ('30000000-0000-0000-0000-000000000004', 'bank-employee@example.test'),
  ('30000000-0000-0000-0000-000000000005', 'bank-client@example.test');

insert into public.profiles (id, email, role, status) values
  ('30000000-0000-0000-0000-000000000001', 'bank-super@example.test', 'super_admin', 'active');

-- The accountant-role guard requires an AAL2 super admin JWT to create accountants.
select set_config('request.jwt.claim.sub', '30000000-0000-0000-0000-000000000001', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"30000000-0000-0000-0000-000000000001"}', false);

insert into public.profiles (id, email, role, status) values
  ('30000000-0000-0000-0000-000000000002', 'bank-view@example.test', 'accountant', 'active'),
  ('30000000-0000-0000-0000-000000000003', 'bank-full@example.test', 'accountant', 'active'),
  ('30000000-0000-0000-0000-000000000004', 'bank-employee@example.test', 'employee', 'active'),
  ('30000000-0000-0000-0000-000000000005', 'bank-client@example.test', 'client', 'active');

-- The accountant-role sync trigger grants 'full'; downgrade one to 'view'.
update public.finance_access
set access_level = 'view'
where user_id = '30000000-0000-0000-0000-000000000002';

insert into public.clients (id, company_name) values
  ('40000000-0000-0000-0000-000000000001', 'Aging Test Client');

insert into public.invoices (
  invoice_number, client_id, status, issue_date, due_date,
  subtotal, tax_total, total, amount_paid, balance_due,
  created_by, updated_by
) values
  ('INV-AGING-1', '40000000-0000-0000-0000-000000000001', 'sent',
   '2026-01-01', '2026-01-31', 500, 0, 500, 0, 500,
   '30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001'),
  ('INV-AGING-2', '40000000-0000-0000-0000-000000000001', 'partial',
   '2026-01-01', '2026-05-01', 1000, 0, 1000, 400, 600,
   '30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001'),
  ('INV-AGING-3', '40000000-0000-0000-0000-000000000001', 'paid',
   '2026-01-01', '2026-01-31', 200, 0, 200, 200, 0,
   '30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001'),
  ('INV-AGING-4', '40000000-0000-0000-0000-000000000001', 'sent',
   '2026-06-20', '2026-07-20', 300, 0, 300, 0, 300,
   '30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001');

-- Accountant with full access creates an account and transactions.
select set_config('request.jwt.claim.sub', '30000000-0000-0000-0000-000000000003', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"30000000-0000-0000-0000-000000000003"}', false);
set role authenticated;

insert into public.bank_accounts (
  name, bank_name, account_number, account_type, currency,
  opening_balance, opening_balance_date
) values (
  'Operating Checking', 'Test Bank', '****1234', 'checking', 'USD',
  1000, '2026-01-01'
);

insert into public.bank_transactions (
  bank_account_id, transaction_date, description, amount, category
)
select
  id, '2026-02-01', 'Client payment received', 2500, 'client_payment'
from public.bank_accounts where name = 'Operating Checking';

insert into public.bank_transactions (
  bank_account_id, transaction_date, description, amount, category
)
select
  id, '2026-02-05', 'Bank service fee', -35, 'bank_fee'
from public.bank_accounts where name = 'Operating Checking';

insert into bank_test_results (test_name, passed)
select
  'Finance full user can create bank account',
  exists (
    select 1 from public.bank_accounts
    where name = 'Operating Checking'
      and opening_balance = 1000
      and created_by = '30000000-0000-0000-0000-000000000003'
  );

insert into bank_test_results (test_name, passed)
select
  'Trigger maintains running balance',
  exists (
    select 1 from public.bank_accounts
    where name = 'Operating Checking' and current_balance = 3465
  );

insert into bank_test_results (test_name, passed)
select
  'Authorship stamped from JWT',
  exists (
    select 1 from public.bank_transactions t
    join public.bank_accounts a on a.id = t.bank_account_id
    where a.name = 'Operating Checking'
      and t.created_by = '30000000-0000-0000-0000-000000000003'
  );

-- Reconcile the fee transaction.
update public.bank_transactions
set is_reconciled = true
where description = 'Bank service fee';

insert into bank_test_results (test_name, passed)
select
  'Reconcile stamps actor and timestamp',
  exists (
    select 1 from public.bank_transactions t
    join public.bank_accounts a on a.id = t.bank_account_id
    where a.name = 'Operating Checking'
      and t.description = 'Bank service fee'
      and t.is_reconciled
      and t.reconciled_by = '30000000-0000-0000-0000-000000000003'
      and t.reconciled_at is not null
  );

do $$
begin
  begin
    update public.bank_transactions
    set amount = -50
    where description = 'Bank service fee';
    insert into bank_test_results (test_name, passed)
    values ('Reconciled transaction amount is locked', false);
  exception when others then
    insert into bank_test_results (test_name, passed)
    values ('Reconciled transaction amount is locked', true);
  end;

  -- Unreconcile is the escape hatch and must work.
  update public.bank_transactions
  set is_reconciled = false
  where description = 'Bank service fee';

  insert into bank_test_results (test_name, passed)
  select
    'Unreconcile clears stamps',
    exists (
      select 1 from public.bank_transactions t
      join public.bank_accounts a on a.id = t.bank_account_id
      where a.name = 'Operating Checking'
        and t.description = 'Bank service fee'
        and not t.is_reconciled
        and t.reconciled_at is null
        and t.reconciled_by is null
    );
end;
$$;

insert into bank_test_results (test_name, passed)
select
  'AR aging returns open invoices only',
  (
    select count(*) from public.finance_ar_aging('2026-06-30'::date)
  ) = 3;

insert into bank_test_results (test_name, passed)
select
  'AR aging buckets are correct',
  exists (
    select 1 from public.finance_ar_aging('2026-06-30'::date)
    where invoice_number = 'INV-AGING-1' and bucket = '90+'
  )
  and exists (
    select 1 from public.finance_ar_aging('2026-06-30'::date)
    where invoice_number = 'INV-AGING-2' and bucket = '31-60'
  )
  and exists (
    select 1 from public.finance_ar_aging('2026-06-30'::date)
    where invoice_number = 'INV-AGING-4' and bucket = 'current'
  );

insert into bank_test_results (test_name, passed)
select
  'Reconcile writes audit event',
  exists (
    select 1 from public.audit_logs
    where action = 'finance.bank_transaction.reconciled'
  );

reset role;

-- View-only accountant can read but not write.
select set_config('request.jwt.claim.sub', '30000000-0000-0000-0000-000000000002', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"30000000-0000-0000-0000-000000000002"}', false);
set role authenticated;

insert into bank_test_results (test_name, passed)
select
  'View-level accountant can read bank accounts',
  (select count(*) from public.bank_accounts) >= 1;

do $$
begin
  begin
    insert into public.bank_transactions (
      bank_account_id, transaction_date, description, amount, category
    )
    select id, '2026-02-06', 'Forbidden', -10, 'other'
    from public.bank_accounts limit 1;
    insert into bank_test_results (test_name, passed)
    values ('View-level accountant cannot write transactions', false);
  exception when others then
    insert into bank_test_results (test_name, passed)
    values ('View-level accountant cannot write transactions', true);
  end;
end;
$$;

reset role;

-- Employee has no finance access at all.
select set_config('request.jwt.claim.sub', '30000000-0000-0000-0000-000000000004', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"30000000-0000-0000-0000-000000000004"}', false);
set role authenticated;

insert into bank_test_results (test_name, passed)
select
  'Employee sees no bank accounts',
  (select count(*) from public.bank_accounts) = 0;

do $$
begin
  begin
    perform * from public.finance_ar_aging('2026-06-30'::date);
    insert into bank_test_results (test_name, passed)
    values ('Employee cannot run AR aging', false);
  exception when others then
    insert into bank_test_results (test_name, passed)
    values ('Employee cannot run AR aging', true);
  end;
end;
$$;

reset role;

-- Client sees nothing.
select set_config('request.jwt.claim.sub', '30000000-0000-0000-0000-000000000005', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"30000000-0000-0000-0000-000000000005"}', false);
set role authenticated;

insert into bank_test_results (test_name, passed)
select
  'Client sees no bank accounts',
  (select count(*) from public.bank_accounts) = 0;

reset role;

insert into bank_test_results (test_name, passed)
select
  'No authenticated DELETE grants',
  not has_table_privilege('authenticated', 'public.bank_accounts', 'DELETE')
  and not has_table_privilege('authenticated', 'public.bank_transactions', 'DELETE');

insert into bank_test_results (test_name, passed)
select
  'RLS enabled on bank tables',
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.bank_accounts'::regclass)
  and (select relrowsecurity from pg_catalog.pg_class where oid = 'public.bank_transactions'::regclass);

do $$
begin
  begin
    insert into public.bank_transactions (
      bank_account_id, transaction_date, description, amount, category
    )
    select id, '2026-02-07', 'Zero amount', 0, 'other'
    from public.bank_accounts limit 1;
    insert into bank_test_results (test_name, passed)
    values ('Transaction cannot be zero amount', false);
  exception when others then
    insert into bank_test_results (test_name, passed)
    values ('Transaction cannot be zero amount', true);
  end;
end;
$$;

select test_name, passed
from bank_test_results
order by test_name;

rollback;
