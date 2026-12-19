begin;

do $guard$
begin
  if coalesce(current_setting('budgets.local_only_test', true), '') <> 'on' then
    raise exception 'This rollback-only budgets test is restricted to the local PGlite runner.';
  end if;
end;
$guard$;

create temporary table budget_test_results (
  test_name text primary key,
  passed boolean not null
);

grant select, insert on budget_test_results to authenticated;

insert into auth.users (id, email) values
  ('90000000-0000-0000-0000-000000000001', 'budget-super@example.test'),
  ('90000000-0000-0000-0000-000000000002', 'budget-accountant@example.test'),
  ('90000000-0000-0000-0000-000000000003', 'budget-manager@example.test'),
  ('90000000-0000-0000-0000-000000000004', 'budget-employee@example.test');

insert into public.profiles (id, email, role, status) values
  ('90000000-0000-0000-0000-000000000001', 'budget-super@example.test', 'super_admin', 'active'),
  ('90000000-0000-0000-0000-000000000003', 'budget-manager@example.test', 'manager', 'active'),
  ('90000000-0000-0000-0000-000000000004', 'budget-employee@example.test', 'employee', 'active');

select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000001', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"90000000-0000-0000-0000-000000000001"}', false);

insert into public.profiles (id, email, role, status) values
  ('90000000-0000-0000-0000-000000000002', 'budget-accountant@example.test', 'accountant', 'active');

insert into public.expense_categories (name, created_by, updated_by)
values ('Office supplies', '90000000-0000-0000-0000-000000000001', '90000000-0000-0000-0000-000000000001');

-- Super admin creates a draft budget.
set role authenticated;

insert into public.finance_budgets (
  name, budget_year, budget_month, amount, currency, notes
) values (
  'March 2026 office budget', 2026, 3, 5000.00, 'USD', 'Monthly cap'
);

insert into budget_test_results (test_name, passed)
select
  'Finance user can create a draft budget',
  exists (
    select 1 from public.finance_budgets
    where name = 'March 2026 office budget'
      and status = 'draft'
      and created_by = '90000000-0000-0000-0000-000000000001'
  );

-- Duplicate scope is rejected by the unique index.
do $$
begin
  begin
    insert into public.finance_budgets (
      name, budget_year, budget_month, amount, currency
    ) values ('Duplicate', 2026, 3, 100.00, 'USD');
    insert into budget_test_results (test_name, passed)
    values ('Duplicate budget scope is rejected', false);
  exception when others then
    insert into budget_test_results (test_name, passed)
    values ('Duplicate budget scope is rejected', true);
  end;
end;
$$;

-- Approve the budget; approver is stamped automatically.
update public.finance_budgets
set status = 'approved'
where name = 'March 2026 office budget';

insert into budget_test_results (test_name, passed)
select
  'Approving a budget stamps the approver',
  exists (
    select 1 from public.finance_budgets
    where name = 'March 2026 office budget'
      and status = 'approved'
      and approved_by = '90000000-0000-0000-0000-000000000001'
      and approved_at is not null
  );

-- An approved budget allows amount, name, and notes corrections.
do $$
begin
  update public.finance_budgets
  set amount = 9999.00,
      name = 'Updated March 2026 office budget',
      notes = 'Revised cap'
  where name = 'March 2026 office budget';

  insert into budget_test_results (test_name, passed)
  select
    'Approved budget details can be edited',
    exists (
      select 1 from public.finance_budgets
      where name = 'Updated March 2026 office budget'
        and amount = 9999.00
        and notes = 'Revised cap'
        and status = 'approved'
    );
end;
$$;

-- A closed budget can be edited and reopened, with immutable scope retained.
update public.finance_budgets
set status = 'closed'
where name = 'Updated March 2026 office budget';

update public.finance_budgets
set amount = 11000.00,
    name = 'Reopened March 2026 office budget',
    notes = 'Updated after closure'
where name = 'Updated March 2026 office budget';

update public.finance_budgets
set status = 'approved'
where name = 'Reopened March 2026 office budget';

insert into budget_test_results (test_name, passed)
select
  'Closed budget can be edited and reopened',
  exists (
    select 1 from public.finance_budgets
    where name = 'Reopened March 2026 office budget'
      and amount = 11000.00
      and notes = 'Updated after closure'
      and status = 'approved'
      and approved_by = '90000000-0000-0000-0000-000000000001'
  );

-- Closed budgets keep their period, category, and currency fixed.
do $$
begin
  update public.finance_budgets
  set status = 'closed'
  where name = 'Reopened March 2026 office budget';

  begin
    update public.finance_budgets
    set budget_month = 4
    where name = 'Reopened March 2026 office budget';
    insert into budget_test_results (test_name, passed)
    values ('Closed budget scope is immutable', false);
  exception when others then
    insert into budget_test_results (test_name, passed)
    values ('Closed budget scope is immutable', true);
  end;
end;
$$;

-- A status change writes an audit log entry.
insert into budget_test_results (test_name, passed)
select
  'Budget status change is audited',
  exists (
    select 1 from public.audit_logs
    where entity_type = 'finance_budget'
      and action = 'finance.budget.status_changed'
      and new_data ->> 'status' = 'approved'
  );

insert into budget_test_results (test_name, passed)
select
  'Budget detail edits are audited without note text',
  exists (
    select 1 from public.audit_logs
    where entity_type = 'finance_budget'
      and action = 'finance.budget.details_updated'
      and (old_data ->> 'amount')::numeric = 9999.00
      and (new_data ->> 'amount')::numeric = 11000.00
      and new_data ->> 'notes_changed' = 'true'
      and new_data ->> 'notes' is null
  );

-- Employee cannot create budgets.
reset role;
select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000004', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"90000000-0000-0000-0000-000000000004"}', false);
set role authenticated;

do $$
begin
  begin
    insert into public.finance_budgets (
      name, budget_year, budget_month, amount, currency
    ) values ('Sneaky', 2026, 4, 100.00, 'USD');
    insert into budget_test_results (test_name, passed)
    values ('Employee cannot create a budget', false);
  exception when others then
    insert into budget_test_results (test_name, passed)
    values ('Employee cannot create a budget', true);
  end;
end;
$$;

-- Employee can read budgets.
insert into budget_test_results (test_name, passed)
select
  'Staff can read budgets',
  exists (
    select 1 from public.finance_budgets
    where name = 'Reopened March 2026 office budget'
      and status = 'closed'
  );

-- Manager cannot write budgets (no finance access).
reset role;
select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000003', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"90000000-0000-0000-0000-000000000003"}', false);
set role authenticated;

do $$
declare
  affected_rows integer;
begin
  begin
    insert into public.finance_budgets (
      name, budget_year, budget_month, amount, currency
    ) values ('Manager attempt', 2026, 5, 100.00, 'USD');
    insert into budget_test_results (test_name, passed)
    values ('Manager without finance access cannot create a budget', false);
  exception when others then
    insert into budget_test_results (test_name, passed)
    values ('Manager without finance access cannot create a budget', true);
  end;

  update public.finance_budgets
  set amount = 1.00
  where name = 'Reopened March 2026 office budget';
  get diagnostics affected_rows = row_count;

  insert into budget_test_results (test_name, passed)
  values ('Manager without finance access cannot edit a budget', affected_rows = 0);
end;
$$;

-- Accountant can create a category-scoped budget.
reset role;
select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000002', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"90000000-0000-0000-0000-000000000002"}', false);
set role authenticated;

insert into public.finance_budgets (
  name, budget_year, expense_category_id, amount, currency
)
select 'Annual supplies', 2026, id, 12000.00, 'USD'
from public.expense_categories where name = 'Office supplies';

insert into budget_test_results (test_name, passed)
select
  'Accountant can create a category-scoped budget',
  exists (
    select 1 from public.finance_budgets
    where name = 'Annual supplies'
      and budget_month is null
      and expense_category_id is not null
      and created_by = '90000000-0000-0000-0000-000000000002'
  );

do $$
begin
  begin
    update public.finance_budgets
    set budget_month = 2
    where name = 'Annual supplies';
    insert into budget_test_results (test_name, passed)
    values ('Draft budget scope is immutable', false);
  exception when others then
    insert into budget_test_results (test_name, passed)
    values ('Draft budget scope is immutable', true);
  end;
end;
$$;

update public.finance_budgets
set status = 'approved'
where name = 'Annual supplies';

update public.finance_budgets
set name = 'Annual office supplies',
    amount = 13500.00,
    notes = 'Accountant update'
where name = 'Annual supplies';

insert into budget_test_results (test_name, passed)
select
  'Accountant can edit an approved budget',
  exists (
    select 1 from public.finance_budgets
    where name = 'Annual office supplies'
      and amount = 13500.00
      and notes = 'Accountant update'
      and status = 'approved'
      and updated_by = '90000000-0000-0000-0000-000000000002'
  );

reset role;

select test_name, passed
from budget_test_results
order by test_name;

rollback;
