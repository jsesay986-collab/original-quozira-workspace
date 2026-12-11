-- Manual Phase 3B finance-records security test for the Supabase SQL Editor.
-- Uses only synthetic Auth/profile/client/finance fixtures and rolls them back.
-- Run the complete script in one go. Do not remove the final ROLLBACK.
begin;
set transaction isolation level repeatable read;

do $preflight$
begin
  if to_regclass('public.payments_received') is null
    or to_regclass('public.expenses') is null
    or to_regclass('public.expense_categories') is null
    or to_regclass('public.finance_receipts') is null
    or to_regclass('public.finance_access') is null
    or to_regprocedure('public.has_finance_access(text)') is null
    or to_regprocedure('public.list_finance_clients()') is null
    or to_regprocedure('public.log_finance_export(text,date,date,boolean,boolean)') is null
    or to_regprocedure('public.log_finance_receipt_download(uuid)') is null then
    raise exception
      'Phase 3B records test stopped: apply and verify the finance records and repair migrations first.';
  end if;

  if exists (
    select 1
    from (values
      ('public.payments_received'::regclass),
      ('public.expenses'::regclass),
      ('public.expense_categories'::regclass),
      ('public.finance_receipts'::regclass)
    ) as finance_tables(table_oid)
    where not (
      select relation.relrowsecurity
      from pg_catalog.pg_class as relation
      where relation.oid = finance_tables.table_oid
    )
  ) then
    raise exception
      'Phase 3B records test stopped: RLS must be enabled on all four finance tables.';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_trigger as trigger_info
    where trigger_info.tgrelid = 'auth.users'::regclass
      and not trigger_info.tgisinternal
  ) then
    raise exception
      'Phase 3B records test stopped: auth.users has a custom trigger. Review it before inserting temporary Auth users.';
  end if;
end;
$preflight$;

create temporary table phase3b_finance_fixture_ids (
  super_admin_id uuid not null,
  admin_id uuid not null,
  manager_id uuid not null,
  employee_id uuid not null,
  client_user_id uuid not null,
  view_user_id uuid not null,
  full_user_id uuid not null,
  company_id uuid not null,
  category_id uuid not null,
  payment_id uuid not null,
  expense_id uuid not null,
  receipt_id uuid not null,
  full_payment_id uuid not null
) on commit drop;

insert into pg_temp.phase3b_finance_fixture_ids
values (
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid()
);

create temporary table phase3b_finance_test_results (
  test_name text primary key,
  passed boolean not null,
  details text not null
) on commit drop;

create function pg_temp.phase3b_finance_set_actor(
  test_user_id uuid,
  assurance_level text
)
returns void
language plpgsql
as $$
begin
  perform pg_catalog.set_config(
    'request.jwt.claim.role',
    case when test_user_id is null then 'anon' else 'authenticated' end,
    true
  );
  perform pg_catalog.set_config(
    'request.jwt.claim.sub',
    coalesce(test_user_id::text, ''),
    true
  );
  perform pg_catalog.set_config(
    'request.jwt.claims',
    pg_catalog.jsonb_build_object(
      'sub', test_user_id,
      'role', case when test_user_id is null then 'anon' else 'authenticated' end,
      'aal', assurance_level
    )::text,
    true
  );
end;
$$;

insert into auth.users (
  id,
  aud,
  role,
  email,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data
)
select fixture.user_id,
       'authenticated',
       'authenticated',
       'phase3b-finance-rollback-' || fixture.role_name || '-'
         || fixture.user_id::text || '@example.invalid',
       now(),
       jsonb_build_object(
         'provider', 'email',
         'providers', jsonb_build_array('email')
       ),
       jsonb_build_object('full_name', 'Synthetic Phase 3B finance test user')
from pg_temp.phase3b_finance_fixture_ids as ids
cross join lateral (
  values
    (ids.super_admin_id, 'super-admin'),
    (ids.admin_id, 'admin'),
    (ids.manager_id, 'manager'),
    (ids.employee_id, 'employee'),
    (ids.client_user_id, 'client'),
    (ids.view_user_id, 'view-only'),
    (ids.full_user_id, 'full-access')
) as fixture(user_id, role_name);

insert into public.profiles (id, email, full_name, role, status)
select fixture.user_id,
       'phase3b-finance-rollback-' || fixture.role_name || '-'
         || fixture.user_id::text || '@example.invalid',
       'Synthetic Phase 3B finance test user',
       fixture.app_role,
       'active'::public.profile_status
from pg_temp.phase3b_finance_fixture_ids as ids
cross join lateral (
  values
    (ids.super_admin_id, 'super-admin', 'super_admin'::public.app_role),
    (ids.admin_id, 'admin', 'admin'::public.app_role),
    (ids.manager_id, 'manager', 'manager'::public.app_role),
    (ids.employee_id, 'employee', 'employee'::public.app_role),
    (ids.client_user_id, 'client', 'client'::public.app_role),
    (ids.view_user_id, 'view-only', 'employee'::public.app_role),
    (ids.full_user_id, 'full-access', 'employee'::public.app_role)
) as fixture(user_id, role_name, app_role);

insert into public.clients (id, company_name)
select company_id, 'Phase 3B Finance Rollback Fixture'
from pg_temp.phase3b_finance_fixture_ids;

do $grant_temp_access$
declare
  temp_schema name;
begin
  select namespace.nspname
  into temp_schema
  from pg_catalog.pg_namespace as namespace
  where namespace.oid = pg_catalog.pg_my_temp_schema();

  execute pg_catalog.format(
    'grant usage on schema %I to authenticated',
    temp_schema
  );
end;
$grant_temp_access$;

grant select on table pg_temp.phase3b_finance_fixture_ids to authenticated;
grant update (
  category_id,
  payment_id,
  expense_id,
  receipt_id,
  full_payment_id
) on table pg_temp.phase3b_finance_fixture_ids to authenticated;
grant select, insert on table pg_temp.phase3b_finance_test_results
  to authenticated;
grant execute on function pg_temp.phase3b_finance_set_actor(uuid, text)
  to authenticated;
do $grant_anon_temp_access$
declare
  temp_schema name;
begin
  select namespace.nspname
  into temp_schema
  from pg_catalog.pg_namespace as namespace
  where namespace.oid = pg_catalog.pg_my_temp_schema();

  execute pg_catalog.format(
    'grant usage on schema %I to anon',
    temp_schema
  );
end;
$grant_anon_temp_access$;
grant select on table pg_temp.phase3b_finance_fixture_ids to anon;

select pg_temp.phase3b_finance_set_actor(ids.super_admin_id, 'aal2')
from pg_temp.phase3b_finance_fixture_ids as ids;
set local role authenticated;

select public.change_staff_role(ids.view_user_id, 'accountant'::public.app_role)
from pg_temp.phase3b_finance_fixture_ids as ids;
select public.change_staff_role(ids.full_user_id, 'accountant'::public.app_role)
from pg_temp.phase3b_finance_fixture_ids as ids;
update public.finance_access
set access_level = 'view'
where user_id = (select view_user_id from pg_temp.phase3b_finance_fixture_ids);

with inserted_category as (
  insert into public.expense_categories (name)
  select 'Phase3B-' || super_admin_id::text
  from pg_temp.phase3b_finance_fixture_ids
  returning id
)
update pg_temp.phase3b_finance_fixture_ids as fixture
set category_id = inserted_category.id
from inserted_category;

with inserted_payment as (
  insert into public.payments_received (
    received_on, client_id, amount, currency, method, reference, note
  )
  select date '2026-01-15',
         company_id,
         125.00,
         'USD',
         'bank_transfer',
         'PHASE3B_REFERENCE_MUST_NOT_BE_AUDITED',
         'PHASE3B_NOTE_MUST_NOT_BE_AUDITED'
  from pg_temp.phase3b_finance_fixture_ids
  returning id
)
update pg_temp.phase3b_finance_fixture_ids as fixture
set payment_id = inserted_payment.id
from inserted_payment;

with inserted_expense as (
  insert into public.expenses (
    expense_date, amount, currency, category_id, payee, paid_by, note,
    client_id
  )
  select date '2026-01-16',
         25.00,
         'USD',
         category_id,
         'Synthetic test payee',
         'Synthetic test payer',
         'PHASE3B_EXPENSE_NOTE_MUST_NOT_BE_AUDITED',
         company_id
  from pg_temp.phase3b_finance_fixture_ids
  returning id
)
update pg_temp.phase3b_finance_fixture_ids as fixture
set expense_id = inserted_expense.id
from inserted_expense;

with inserted_receipt as (
  insert into public.finance_receipts (
    expense_id, storage_path, content_type, size_bytes, original_filename
  )
  select expense_id,
         receipt_id::text,
         'application/pdf',
         100,
         'synthetic-receipt.pdf'
  from pg_temp.phase3b_finance_fixture_ids
  returning id
)
update pg_temp.phase3b_finance_fixture_ids as fixture
set receipt_id = inserted_receipt.id
from inserted_receipt;

reset role;

-- Each non-finance profile must see zero rows from every finance table.
set local role authenticated;
do $denied_read_checks$
declare
  fixture record;
  visible_count bigint;
  actor record;
begin
  select * into fixture from pg_temp.phase3b_finance_fixture_ids;

  for actor in
    select fixture_user.user_id, fixture_user.label, fixture_user.aal
    from (values
      (fixture.admin_id, 'Admin without a finance grant', 'aal2'),
      (fixture.manager_id, 'Manager without a finance grant', 'aal2'),
      (fixture.employee_id, 'Employee without a finance grant', 'aal2'),
      (fixture.client_user_id, 'Client without a finance grant', 'aal2'),
      (fixture.super_admin_id, 'Super Administrator without AAL2', 'aal1')
    ) as fixture_user(user_id, label, aal)
  loop
    perform pg_temp.phase3b_finance_set_actor(actor.user_id, actor.aal);

    select count(*) into visible_count
    from public.payments_received;
    if visible_count <> 0 then
      raise exception 'FAIL: % can read the fixture payment.', actor.label;
    end if;

    select count(*) into visible_count
    from public.expenses;
    if visible_count <> 0 then
      raise exception 'FAIL: % can read the fixture expense.', actor.label;
    end if;

    select count(*) into visible_count
    from public.expense_categories;
    if visible_count <> 0 then
      raise exception 'FAIL: % can read the fixture category.', actor.label;
    end if;

    select count(*) into visible_count
    from public.finance_receipts;
    if visible_count <> 0 then
      raise exception 'FAIL: % can read the fixture receipt metadata.', actor.label;
    end if;

    insert into pg_temp.phase3b_finance_test_results
    values (
      actor.label || ' sees no finance fixture rows',
      true,
      'Payments, expenses, categories and receipt metadata each returned zero visible rows.'
    );
  end loop;
end;
$denied_read_checks$;
reset role;

-- An unauthenticated session has no table or RPC access to finance records.
select pg_temp.phase3b_finance_set_actor(null, 'aal1');
set local role anon;
do $anonymous_read_checks$
declare
  fixture record;
  denied_count integer := 0;
begin
  select * into fixture from pg_temp.phase3b_finance_fixture_ids;

  begin
    perform 1 from public.payments_received where id = fixture.payment_id;
  exception when insufficient_privilege then denied_count := denied_count + 1;
  end;
  begin
    perform 1 from public.expenses where id = fixture.expense_id;
  exception when insufficient_privilege then denied_count := denied_count + 1;
  end;
  begin
    perform 1 from public.expense_categories where id = fixture.category_id;
  exception when insufficient_privilege then denied_count := denied_count + 1;
  end;
  begin
    perform 1 from public.finance_receipts where id = fixture.receipt_id;
  exception when insufficient_privilege then denied_count := denied_count + 1;
  end;

  if denied_count <> 4 then
    raise exception
      'FAIL: anon did not receive privilege denial for all four finance tables.';
  end if;
end;
$anonymous_read_checks$;
reset role;
insert into pg_temp.phase3b_finance_test_results
values (
  'Unauthenticated session cannot read finance tables',
  true,
  'The anon database role received insufficient-privilege errors for all four finance tables.'
);

-- View access reads all four fixture records but cannot write or export.
select pg_temp.phase3b_finance_set_actor(ids.view_user_id, 'aal2')
from pg_temp.phase3b_finance_fixture_ids as ids;
set local role authenticated;
do $view_only_checks$
declare
  fixture record;
  visible_count bigint;
  affected_count bigint;
  payment_insert_denied boolean := false;
  expense_insert_denied boolean := false;
  category_insert_denied boolean := false;
  receipt_insert_denied boolean := false;
  export_denied boolean := false;
begin
  select * into fixture from pg_temp.phase3b_finance_fixture_ids;

  select count(*) into visible_count from public.payments_received
  where id = fixture.payment_id;
  if visible_count <> 1 then
    raise exception 'FAIL: view-only user cannot read the fixture payment.';
  end if;
  select count(*) into visible_count from public.expenses
  where id = fixture.expense_id;
  if visible_count <> 1 then
    raise exception 'FAIL: view-only user cannot read the fixture expense.';
  end if;
  select count(*) into visible_count from public.expense_categories
  where id = fixture.category_id;
  if visible_count <> 1 then
    raise exception 'FAIL: view-only user cannot read the fixture category.';
  end if;
  select count(*) into visible_count from public.finance_receipts
  where id = fixture.receipt_id;
  if visible_count <> 1 then
    raise exception 'FAIL: view-only user cannot read fixture receipt metadata.';
  end if;

  begin
    insert into public.payments_received (
      received_on, client_id, amount, currency, method
    )
    values (date '2026-01-20', fixture.company_id, 1, 'USD', 'cash');
  exception when raise_exception or insufficient_privilege then
    payment_insert_denied := true;
  end;

  begin
    insert into public.expenses (
      expense_date, amount, category_id, payee, paid_by
    )
    values (
      date '2026-01-21',
      1.00,
      fixture.category_id,
      'View-only insert attempt',
      'View-only insert attempt'
    );
  exception when raise_exception or insufficient_privilege then
    expense_insert_denied := true;
  end;

  begin
    insert into public.expense_categories (name)
    values ('View-only category attempt ' || fixture.view_user_id::text);
  exception when raise_exception or insufficient_privilege then
    category_insert_denied := true;
  end;

  begin
    insert into public.finance_receipts (
      expense_id, storage_path, content_type, size_bytes, original_filename
    )
    values (
      fixture.expense_id,
      fixture.full_payment_id::text,
      'application/pdf',
      100,
      'view-only-attempt.pdf'
    );
  exception when raise_exception or insufficient_privilege then
    receipt_insert_denied := true;
  end;

  update public.payments_received
  set amount = 126.00
  where id = fixture.payment_id;
  get diagnostics affected_count = row_count;
  if affected_count <> 0 then
    raise exception 'FAIL: view-only user changed a payment.';
  end if;

  update public.payments_received
  set status = 'void', void_reason = 'View-only void attempt'
  where id = fixture.payment_id;
  get diagnostics affected_count = row_count;
  if affected_count <> 0 then
    raise exception 'FAIL: view-only user voided a payment.';
  end if;

  update public.expenses
  set amount = 26.00
  where id = fixture.expense_id;
  get diagnostics affected_count = row_count;
  if affected_count <> 0 then
    raise exception 'FAIL: view-only user changed an expense.';
  end if;

  update public.expenses
  set status = 'void', void_reason = 'View-only void attempt'
  where id = fixture.expense_id;
  get diagnostics affected_count = row_count;
  if affected_count <> 0 then
    raise exception 'FAIL: view-only user voided an expense.';
  end if;

  update public.expense_categories
  set is_active = false
  where id = fixture.category_id;
  get diagnostics affected_count = row_count;
  if affected_count <> 0 then
    raise exception 'FAIL: view-only user changed a category.';
  end if;

  update public.finance_receipts
  set upload_status = 'failed'
  where id = fixture.receipt_id;
  get diagnostics affected_count = row_count;
  if affected_count <> 0 then
    raise exception 'FAIL: view-only user changed receipt metadata.';
  end if;

  begin
    perform public.log_finance_export(
      'payments',
      date '2026-01-01',
      date '2026-01-31',
      false,
      false
    );
  exception when raise_exception then
    export_denied := true;
  end;

  if not payment_insert_denied
    or not expense_insert_denied
    or not category_insert_denied
    or not receipt_insert_denied
    or not export_denied then
    raise exception
      'FAIL: view-only insert or export was not rejected for every finance record type.';
  end if;

  insert into pg_temp.phase3b_finance_test_results
  values (
    'View-only user reads records but cannot insert, edit, void or export',
    true,
    'All four fixture tables were readable; inserts for payments, expenses, categories and receipt metadata plus export were rejected; edits and void attempts across payment/expense/category/receipt rows affected zero rows.'
  );
end;
$view_only_checks$;
reset role;

-- A view permission can use the narrow client-name RPC, but other users cannot.
set local role authenticated;
do $client_lookup_checks$
declare
  fixture record;
  visible_count bigint;
  actor record;
begin
  select * into fixture from pg_temp.phase3b_finance_fixture_ids;

  for actor in
    select fixture_user.user_id, fixture_user.label, fixture_user.aal
    from (values
      (fixture.admin_id, 'Admin without finance access', 'aal2'),
      (fixture.manager_id, 'Manager without finance access', 'aal2'),
      (fixture.employee_id, 'Employee without finance access', 'aal2'),
      (fixture.client_user_id, 'Client', 'aal2'),
      (fixture.super_admin_id, 'AAL1 Super Administrator', 'aal1')
    ) as fixture_user(user_id, label, aal)
  loop
    perform pg_temp.phase3b_finance_set_actor(actor.user_id, actor.aal);
    select count(*) into visible_count
    from public.list_finance_clients() as client
    where client.client_id = fixture.company_id;
    if visible_count <> 0 then
      raise exception 'FAIL: % can use the finance client lookup.', actor.label;
    end if;
  end loop;

  perform pg_temp.phase3b_finance_set_actor(fixture.view_user_id, 'aal2');
  select count(*) into visible_count
  from public.list_finance_clients() as client
  where client.client_id = fixture.company_id;
  if visible_count <> 1 then
    raise exception 'FAIL: finance view user cannot use the narrow client lookup.';
  end if;

  perform pg_temp.phase3b_finance_set_actor(fixture.full_user_id, 'aal2');
  select count(*) into visible_count
  from public.list_finance_clients() as client
  where client.client_id = fixture.company_id;
  if visible_count <> 1 then
    raise exception 'FAIL: finance full user cannot use the narrow client lookup.';
  end if;

  insert into pg_temp.phase3b_finance_test_results
  values (
    'Finance client-name lookup requires finance access',
    true,
    'Only the AAL2 view/full fixtures returned the synthetic client id and company name.'
  );
end;
$client_lookup_checks$;
reset role;

-- Full access updates business fields, creates a payment, and voids with reason.
select pg_temp.phase3b_finance_set_actor(ids.full_user_id, 'aal2')
from pg_temp.phase3b_finance_fixture_ids as ids;
set local role authenticated;
update public.payments_received
set amount = 130.00,
    currency = 'EUR',
    received_on = date '2026-01-17',
    note = 'PHASE3B_UPDATED_NOTE_MUST_NOT_BE_AUDITED',
    reference = 'PHASE3B_UPDATED_REFERENCE_MUST_NOT_BE_AUDITED'
where id = (select payment_id from pg_temp.phase3b_finance_fixture_ids);

update public.expenses
set amount = 30.00,
    currency = 'EUR',
    expense_date = date '2026-01-18',
    payee = 'Synthetic updated payee',
    note = 'PHASE3B_UPDATED_EXPENSE_NOTE_MUST_NOT_BE_AUDITED'
where id = (select expense_id from pg_temp.phase3b_finance_fixture_ids);

update public.expenses
set status = 'void',
    void_reason = 'Synthetic expense correction reason'
where id = (select expense_id from pg_temp.phase3b_finance_fixture_ids);

with inserted_full_payment as (
  insert into public.payments_received (
    received_on, client_id, amount, currency, method, note
  )
  select date '2026-01-19',
         company_id,
         9.00,
         'USD',
         'cash',
         'Synthetic full-access void fixture'
  from pg_temp.phase3b_finance_fixture_ids
  returning id
)
update pg_temp.phase3b_finance_fixture_ids as fixture
set full_payment_id = inserted_full_payment.id
from inserted_full_payment;

update public.payments_received
set status = 'void',
    void_reason = 'Synthetic correction reason'
where id = (select full_payment_id from pg_temp.phase3b_finance_fixture_ids);

update public.expense_categories
set name = 'Phase3B-Updated-' || id::text,
    is_active = false
where id = (select category_id from pg_temp.phase3b_finance_fixture_ids);
reset role;

do $audit_and_void_checks$
declare
  fixture record;
  payment_event public.audit_logs%rowtype;
  expense_event public.audit_logs%rowtype;
  category_event public.audit_logs%rowtype;
  voided_payment public.payments_received%rowtype;
  voided_expense public.expenses%rowtype;
begin
  select * into fixture from pg_temp.phase3b_finance_fixture_ids;

  select * into payment_event
  from public.audit_logs
  where entity_type = 'finance_payment'
    and entity_id = fixture.payment_id
    and action = 'finance.payment.updated'
  order by created_at desc
  limit 1;

  if payment_event.id is null
    or (payment_event.old_data ->> 'amount')::numeric <> 125
    or (payment_event.new_data ->> 'amount')::numeric <> 130
    or payment_event.old_data ->> 'currency' <> 'USD'
    or payment_event.new_data ->> 'currency' <> 'EUR'
    or payment_event.old_data ? 'note'
    or payment_event.new_data ? 'note'
    or payment_event.old_data ? 'reference'
    or payment_event.new_data ? 'reference'
    or position('PHASE3B_' in payment_event.old_data::text) > 0
    or position('PHASE3B_' in payment_event.new_data::text) > 0 then
    raise exception
      'FAIL: payment audit event is missing business snapshots or contains note/reference text.';
  end if;

  select * into expense_event
  from public.audit_logs
  where entity_type = 'finance_expense'
    and entity_id = fixture.expense_id
    and action = 'finance.expense.updated'
  order by created_at desc
  limit 1;

  if expense_event.id is null
    or (expense_event.old_data ->> 'amount')::numeric <> 25
    or (expense_event.new_data ->> 'amount')::numeric <> 30
    or expense_event.old_data ->> 'payee' <> 'Synthetic test payee'
    or expense_event.new_data ->> 'payee' <> 'Synthetic updated payee'
    or expense_event.old_data ? 'note'
    or expense_event.new_data ? 'note'
    or position('PHASE3B_' in expense_event.old_data::text) > 0
    or position('PHASE3B_' in expense_event.new_data::text) > 0 then
    raise exception
      'FAIL: expense audit event is missing business snapshots or contains note text.';
  end if;

  select * into category_event
  from public.audit_logs
  where entity_type = 'finance_expense_category'
    and entity_id = fixture.category_id
    and action = 'finance.expense_category.updated'
  order by created_at desc
  limit 1;

  if category_event.id is null
    or category_event.old_data <> jsonb_build_object(
      'name', 'Phase3B-' || fixture.super_admin_id::text,
      'is_active', true
    )
    or category_event.new_data <> jsonb_build_object(
      'name', 'Phase3B-Updated-' || fixture.category_id::text,
      'is_active', false
    ) then
    raise exception
      'FAIL: category audit event is missing exact old/new name and active-state snapshots.';
  end if;

  select * into voided_payment
  from public.payments_received
  where id = fixture.full_payment_id;
  if voided_payment.status <> 'void'
    or voided_payment.void_reason <> 'Synthetic correction reason'
    or voided_payment.voided_by <> fixture.full_user_id
    or voided_payment.voided_at is null then
    raise exception
      'FAIL: full-access user could not create and void a record with a reason.';
  end if;

  select * into voided_expense
  from public.expenses
  where id = fixture.expense_id;
  if voided_expense.status <> 'void'
    or voided_expense.void_reason <> 'Synthetic expense correction reason'
    or voided_expense.voided_by <> fixture.full_user_id
    or voided_expense.voided_at is null then
    raise exception
      'FAIL: full-access user could not void an expense with a reason.';
  end if;

  insert into pg_temp.phase3b_finance_test_results
  values (
    'Full access creates and voids; audit snapshots are safe',
    true,
    'The void reason and actor were retained; update audit snapshots include business fields but no notes/references.'
  );

  insert into pg_temp.phase3b_finance_test_results
  values (
    'Expense-category audit records exact old and new values',
    true,
    'The category audit event contains only the old/new name and is_active values.'
  );
end;
$audit_and_void_checks$;

select pg_temp.phase3b_finance_set_actor(ids.full_user_id, 'aal2')
from pg_temp.phase3b_finance_fixture_ids as ids;
set local role authenticated;
do $voided_record_protection_check$
declare
  fixture record;
  payment_edit_rejected boolean := false;
  expense_edit_rejected boolean := false;
  payment_delete_rejected boolean := false;
  expense_delete_rejected boolean := false;
  category_delete_rejected boolean := false;
  receipt_delete_rejected boolean := false;
  retained_count bigint;
begin
  select * into fixture from pg_temp.phase3b_finance_fixture_ids;

  begin
    update public.payments_received
    set amount = 10
    where id = fixture.full_payment_id;
  exception when raise_exception then
    payment_edit_rejected := true;
  end;
  begin
    update public.expenses
    set amount = 10
    where id = fixture.expense_id;
  exception when raise_exception then
    expense_edit_rejected := true;
  end;

  begin
    delete from public.payments_received
    where id = fixture.full_payment_id;
  exception when insufficient_privilege then
    payment_delete_rejected := true;
  end;

  begin
    delete from public.expenses
    where id = fixture.expense_id;
  exception when insufficient_privilege then
    expense_delete_rejected := true;
  end;

  begin
    delete from public.expense_categories
    where id = fixture.category_id;
  exception when insufficient_privilege then
    category_delete_rejected := true;
  end;

  begin
    delete from public.finance_receipts
    where id = fixture.receipt_id;
  exception when insufficient_privilege then
    receipt_delete_rejected := true;
  end;

  select count(*) into retained_count
  from public.payments_received
  where id = fixture.full_payment_id and status = 'void';

  if not payment_edit_rejected
    or not expense_edit_rejected
    or not payment_delete_rejected
    or not expense_delete_rejected
    or not category_delete_rejected
    or not receipt_delete_rejected
    or retained_count <> 1
    or not exists (
      select 1 from public.expenses where id = fixture.expense_id
    )
    or not exists (
      select 1 from public.expense_categories where id = fixture.category_id
    )
    or not exists (
      select 1 from public.finance_receipts where id = fixture.receipt_id
    ) then
    raise exception
      'FAIL: a finance row was deleted or an expected delete denial did not occur.';
  end if;

  insert into pg_temp.phase3b_finance_test_results
  values (
    'Voided records cannot be edited and hard deletes are blocked',
    true,
    'An attempted edit to a voided payment raised an exception; DELETE was denied for payments, expenses, categories and receipt metadata; fixture rows remained.'
  );
end;
$voided_record_protection_check$;
reset role;

-- Non-staff receipt download attempts must raise before writing an audit event.
set local role authenticated;
do $client_receipt_download_check$
declare
  fixture record;
  rejected boolean := false;
begin
  select * into fixture from pg_temp.phase3b_finance_fixture_ids;
  perform pg_temp.phase3b_finance_set_actor(fixture.client_user_id, 'aal2');

  begin
    perform public.log_finance_receipt_download(fixture.receipt_id);
  exception when raise_exception then
    rejected := true;
  end;

  if not rejected then
    raise exception 'FAIL: a client was not rejected by receipt-download logging.';
  end if;
end;
$client_receipt_download_check$;
reset role;

do $receipt_download_audit_check$
declare
  fixture record;
begin
  select * into fixture from pg_temp.phase3b_finance_fixture_ids;

  if exists (
    select 1 from public.audit_logs
    where actor_id = fixture.client_user_id
      and entity_type = 'finance_receipt'
      and entity_id = fixture.receipt_id
  ) then
    raise exception
      'FAIL: a denied client receipt-download attempt wrote an audit event.';
  end if;

  insert into pg_temp.phase3b_finance_test_results
  values (
    'Client receipt-download request raises and writes no audit row',
    true,
    'The non-staff exception occurred and no receipt audit event was created for the client fixture.'
  );
end;
$receipt_download_audit_check$;

-- Export audit must capture both history-inclusion choices.
set local role authenticated;
select pg_temp.phase3b_finance_set_actor(ids.full_user_id, 'aal2')
from pg_temp.phase3b_finance_fixture_ids as ids;
select public.log_finance_export(
  'payments',
  date '2026-01-01',
  date '2026-01-31',
  true,
  true
);
reset role;

do $export_audit_check$
declare
  fixture record;
begin
  select * into fixture from pg_temp.phase3b_finance_fixture_ids;

  if not exists (
    select 1
    from public.audit_logs
    where actor_id = fixture.full_user_id
      and action = 'finance.exported'
      and entity_type = 'finance_export'
      and new_data ->> 'record_type' = 'payments'
      and new_data ->> 'from' = '2026-01-01'
      and new_data ->> 'through' = '2026-01-31'
      and new_data ->> 'include_voided' = 'true'
      and new_data ->> 'include_deleted' = 'true'
  ) then
    raise exception
      'FAIL: export audit event did not record type, dates and both include choices.';
  end if;

  insert into pg_temp.phase3b_finance_test_results
  values (
    'Finance export audit records include_voided and include_deleted',
    true,
    'The synthetic full-access export event recorded payments, the exact date range, include_voided=true and include_deleted=true.'
  );
end;
$export_audit_check$;

select test_name, passed, details
from pg_temp.phase3b_finance_test_results
order by test_name;

rollback;
