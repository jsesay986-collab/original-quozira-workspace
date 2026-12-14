begin;

do $guard$
begin
  if coalesce(current_setting('ledger.local_only_test', true), '') <> 'on' then
    raise exception 'This rollback-only ledger test is restricted to the local PGlite runner.';
  end if;
end;
$guard$;

create temporary table ledger_test_results (
  test_name text primary key,
  passed boolean not null
);

grant select, insert on ledger_test_results to authenticated;

insert into auth.users (id, email) values
  ('32000000-0000-0000-0000-000000000001', 'ledger-super@example.test'),
  ('32000000-0000-0000-0000-000000000002', 'ledger-view@example.test'),
  ('32000000-0000-0000-0000-000000000003', 'ledger-full@example.test'),
  ('32000000-0000-0000-0000-000000000004', 'ledger-employee@example.test');

insert into public.profiles (id, email, role, status) values
  ('32000000-0000-0000-0000-000000000001', 'ledger-super@example.test', 'super_admin', 'active');

select set_config('request.jwt.claim.sub', '32000000-0000-0000-0000-000000000001', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"32000000-0000-0000-0000-000000000001"}', false);

insert into public.profiles (id, email, role, status) values
  ('32000000-0000-0000-0000-000000000002', 'ledger-view@example.test', 'accountant', 'active'),
  ('32000000-0000-0000-0000-000000000003', 'ledger-full@example.test', 'accountant', 'active'),
  ('32000000-0000-0000-0000-000000000004', 'ledger-employee@example.test', 'employee', 'active');

update public.finance_access
set access_level = 'view'
where user_id = '32000000-0000-0000-0000-000000000002';

-- Full-access accountant builds the chart and entries.
select set_config('request.jwt.claim.sub', '32000000-0000-0000-0000-000000000003', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"32000000-0000-0000-0000-000000000003"}', false);
set role authenticated;

insert into public.ledger_accounts (code, name, account_type) values
  ('1000', 'Cash', 'asset'),
  ('4000', 'Revenue', 'revenue'),
  ('6000', 'Expenses', 'expense');

insert into public.journal_entries (entry_date, description) values
  ('2026-01-15', 'Recorded client payment'),
  ('2026-01-16', 'Recorded office expense');

insert into public.journal_lines (journal_entry_id, ledger_account_id, debit, credit)
select e.id, a.id, 500, 0
from public.journal_entries e, public.ledger_accounts a
where e.description = 'Recorded client payment' and a.code = '1000';

insert into public.journal_lines (journal_entry_id, ledger_account_id, debit, credit)
select e.id, a.id, 0, 500
from public.journal_entries e, public.ledger_accounts a
where e.description = 'Recorded client payment' and a.code = '4000';

insert into public.journal_lines (journal_entry_id, ledger_account_id, debit, credit)
select e.id, a.id, 120, 0
from public.journal_entries e, public.ledger_accounts a
where e.description = 'Recorded office expense' and a.code = '6000';

insert into public.journal_lines (journal_entry_id, ledger_account_id, debit, credit)
select e.id, a.id, 0, 120
from public.journal_entries e, public.ledger_accounts a
where e.description = 'Recorded office expense' and a.code = '1000';

insert into ledger_test_results (test_name, passed)
select
  'Entry numbers auto-assigned',
  (select count(*) from public.journal_entries
   where entry_number like 'JE-2026-%') = 2;

update public.journal_entries set status = 'posted'
where description = 'Recorded client payment';

update public.journal_entries set status = 'posted'
where description = 'Recorded office expense';

insert into ledger_test_results (test_name, passed)
select
  'Balanced entries post with stamps',
  exists (
    select 1 from public.journal_entries
    where description = 'Recorded client payment'
      and status = 'posted'
      and posted_by = '32000000-0000-0000-0000-000000000003'
      and posted_at is not null
  );

do $$
begin
  begin
    update public.journal_entries set description = 'Tampered'
    where description = 'Recorded client payment';
    insert into ledger_test_results (test_name, passed)
    values ('Posted entry edit rejected', false);
  exception when others then
    insert into ledger_test_results (test_name, passed)
    values ('Posted entry edit rejected', true);
  end;
end;
$$;

do $$
begin
  begin
    insert into public.journal_entries (entry_date, description) values
      ('2026-01-17', 'Unbalanced entry');
    insert into public.journal_lines (journal_entry_id, ledger_account_id, debit, credit)
    select e.id, a.id, 100, 0
    from public.journal_entries e, public.ledger_accounts a
    where e.description = 'Unbalanced entry' and a.code = '1000';
    insert into public.journal_lines (journal_entry_id, ledger_account_id, debit, credit)
    select e.id, a.id, 0, 90
    from public.journal_entries e, public.ledger_accounts a
    where e.description = 'Unbalanced entry' and a.code = '4000';
    update public.journal_entries set status = 'posted'
    where description = 'Unbalanced entry';
    insert into ledger_test_results (test_name, passed)
    values ('Unbalanced entry cannot post', false);
  exception when others then
    insert into ledger_test_results (test_name, passed)
    values ('Unbalanced entry cannot post', true);
  end;
end;
$$;

do $$
begin
  begin
    insert into public.journal_entries (entry_date, description) values
      ('2026-01-18', 'Line on posted entry');
    update public.journal_entries set status = 'posted'
    where description = 'Line on posted entry';
    insert into ledger_test_results (test_name, passed)
    values ('Entry without lines cannot post', false);
  exception when others then
    insert into ledger_test_results (test_name, passed)
    values ('Entry without lines cannot post', true);
  end;
end;
$$;

insert into ledger_test_results (test_name, passed)
select
  'Trial balance reflects posted entries',
  exists (
    select 1 from public.ledger_trial_balance('2026-12-31'::date)
    where account_code = '1000' and balance = 380
  )
  and exists (
    select 1 from public.ledger_trial_balance('2026-12-31'::date)
    where account_code = '4000' and balance = -500
  )
  and exists (
    select 1 from public.ledger_trial_balance('2026-12-31'::date)
    where account_code = '6000' and balance = 120
  );

insert into ledger_test_results (test_name, passed)
select
  'Trial balance totals zero',
  coalesce((
    select sum(debit_total) - sum(credit_total)
    from public.ledger_trial_balance('2026-12-31'::date)
  ), 0) = 0;

insert into ledger_test_results (test_name, passed)
select
  'Posting writes audit event',
  exists (
    select 1 from public.audit_logs
    where action = 'finance.ledger.journal_entries.updated'
  );

reset role;

-- View-level accountant reads but cannot write.
select set_config('request.jwt.claim.sub', '32000000-0000-0000-0000-000000000002', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"32000000-0000-0000-0000-000000000002"}', false);
set role authenticated;

insert into ledger_test_results (test_name, passed)
select
  'View-level accountant can read ledger',
  (select count(*) from public.ledger_accounts) >= 3
  and (select count(*) from public.journal_entries) >= 2;

do $$
begin
  begin
    insert into public.ledger_accounts (code, name, account_type)
    values ('9999', 'Forbidden', 'asset');
    insert into ledger_test_results (test_name, passed)
    values ('View-level accountant cannot create accounts', false);
  exception when others then
    insert into ledger_test_results (test_name, passed)
    values ('View-level accountant cannot create accounts', true);
  end;
end;
$$;

reset role;

-- Employee sees nothing.
select set_config('request.jwt.claim.sub', '32000000-0000-0000-0000-000000000004', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"32000000-0000-0000-0000-000000000004"}', false);
set role authenticated;

insert into ledger_test_results (test_name, passed)
select
  'Employee sees no ledger data',
  (select count(*) from public.ledger_accounts) = 0
  and (select count(*) from public.journal_entries) = 0;

reset role;

insert into ledger_test_results (test_name, passed)
select
  'RLS enabled on ledger tables',
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.ledger_accounts'::regclass)
  and (select relrowsecurity from pg_catalog.pg_class where oid = 'public.journal_entries'::regclass)
  and (select relrowsecurity from pg_catalog.pg_class where oid = 'public.journal_lines'::regclass);

select test_name, passed
from ledger_test_results
order by test_name;

rollback;
