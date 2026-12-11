-- Draft only. Manual rollback-only test. Do not run until both migration
-- drafts have been reviewed and applied one at a time to a test target.
begin;
set transaction isolation level repeatable read;

do $preflight$
begin
  if to_regclass('public.payments_received') is null
    or to_regclass('public.expenses') is null
    or to_regclass('public.finance_receipts') is null
    or to_regclass('public.finance_access') is null
    or to_regprocedure('public.soft_delete_finance_payment(uuid,text)') is null
    or to_regprocedure('public.restore_finance_payment(uuid)') is null
    or to_regprocedure('public.soft_delete_finance_expense(uuid,text)') is null
    or to_regprocedure('public.restore_finance_expense(uuid)') is null
    or to_regprocedure('public.log_finance_export(text,date,date,boolean,boolean)') is null
    or to_regprocedure('public.log_finance_receipt_download(uuid)') is null then
    raise exception
      'Draft test stopped: apply and verify the finance soft-delete migrations first.';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_trigger as trigger
    where trigger.tgrelid = 'public.finance_access'::regclass
      and trigger.tgname = 'finance_access_accountant_only'
      and not trigger.tgisinternal
  ) then
    raise exception
      'Draft test stopped: apply the accountant-only finance access migration first.';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_attribute as attribute
    where attribute.attrelid = 'public.payments_received'::regclass
      and attribute.attname = 'deleted_status'
      and not attribute.attisdropped
  ) or not exists (
    select 1
    from pg_catalog.pg_attribute as attribute
    where attribute.attrelid = 'public.expenses'::regclass
      and attribute.attname = 'deleted_status'
      and not attribute.attisdropped
  ) then
    raise exception
      'Draft test stopped: deleted_status is missing.';
  end if;
end;
$preflight$;

create temporary table finance_soft_fixture_ids (
  super_admin_id uuid not null,
  accountant_id uuid not null,
  view_user_id uuid not null,
  client_id uuid not null,
  company_id uuid not null,
  category_id uuid not null,
  payment_id uuid not null,
  expense_id uuid not null,
  receipt_id uuid not null
) on commit drop;

insert into pg_temp.finance_soft_fixture_ids
values (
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

create temporary table finance_soft_test_results (
  test_name text primary key,
  passed boolean not null,
  details text not null
) on commit drop;

create function pg_temp.finance_soft_set_actor(
  test_user_id uuid,
  assurance_level text
)
returns void
language plpgsql
as $$
begin
  perform pg_catalog.set_config(
    'request.jwt.claim.role',
    'authenticated',
    true
  );
  perform pg_catalog.set_config(
    'request.jwt.claim.sub',
    test_user_id::text,
    true
  );
  perform pg_catalog.set_config(
    'request.jwt.claims',
    pg_catalog.jsonb_build_object(
      'sub', test_user_id,
      'role', 'authenticated',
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
       'finance-soft-' || fixture.role_name || '-'
         || fixture.user_id::text || '@example.invalid',
       now(),
       jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
       jsonb_build_object('full_name', 'Synthetic finance soft-delete test')
from pg_temp.finance_soft_fixture_ids as ids
cross join lateral (
  values
    (ids.super_admin_id, 'super-admin'),
    (ids.accountant_id, 'accountant'),
    (ids.view_user_id, 'admin'),
    (ids.client_id, 'client')
) as fixture(user_id, role_name);

select pg_catalog.set_config(
  'request.jwt.claim.role',
  'authenticated',
  true
),
pg_catalog.set_config(
  'request.jwt.claim.sub',
  ids.super_admin_id::text,
  true
),
pg_catalog.set_config(
  'request.jwt.claims',
  pg_catalog.jsonb_build_object(
    'sub', ids.super_admin_id,
    'role', 'authenticated',
    'aal', 'aal2'
  )::text,
  true
)
from pg_temp.finance_soft_fixture_ids as ids;

insert into public.profiles (id, email, full_name, role, status)
select fixture.user_id,
       'finance-soft-' || fixture.role_name || '-'
         || fixture.user_id::text || '@example.invalid',
       'Synthetic finance soft-delete test',
       fixture.app_role,
       'active'::public.profile_status
from pg_temp.finance_soft_fixture_ids as ids
cross join lateral (
  values
    (ids.super_admin_id, 'super-admin', 'super_admin'::public.app_role),
    (ids.accountant_id, 'accountant', 'accountant'::public.app_role),
    (ids.view_user_id, 'admin', 'admin'::public.app_role),
    (ids.client_id, 'client', 'client'::public.app_role)
) as fixture(user_id, role_name, app_role);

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

grant select on table pg_temp.finance_soft_fixture_ids to authenticated;
grant select, insert on table pg_temp.finance_soft_test_results
  to authenticated;
grant execute on function pg_temp.finance_soft_set_actor(uuid, text)
  to authenticated;

do $setup$
declare
  fixture record;
begin
  select * into fixture
  from pg_temp.finance_soft_fixture_ids;

  perform pg_temp.finance_soft_set_actor(
    fixture.super_admin_id,
    'aal2'
  );

  insert into public.clients (id, company_name)
  values (fixture.company_id, '[FINANCE SOFT DELETE TEST]');

  insert into public.expense_categories (id, name, created_by, updated_by)
  values (
    fixture.category_id,
    '[FINANCE SOFT DELETE TEST] Other',
    fixture.super_admin_id,
    fixture.super_admin_id
  );

  insert into public.payments_received (
    id,
    received_on,
    client_id,
    amount,
    currency,
    method,
    reference,
    note,
    invoice_reference,
    created_by,
    updated_by
  )
  values (
    fixture.payment_id,
    current_date,
    fixture.company_id,
    100,
    'USD',
    'bank_transfer',
    'PRIVATE-REFERENCE-FIXTURE',
    'PRIVATE-NOTE-FIXTURE',
    'PRIVATE-INVOICE-FIXTURE',
    fixture.super_admin_id,
    fixture.super_admin_id
  );

  insert into public.expenses (
    id,
    expense_date,
    amount,
    currency,
    category_id,
    payee,
    paid_by,
    note,
    client_id,
    created_by,
    updated_by
  )
  values (
    fixture.expense_id,
    current_date,
    50,
    'USD',
    fixture.category_id,
    'PRIVATE-PAYEE-FIXTURE',
    'Synthetic payer',
    'PRIVATE-NOTE-FIXTURE',
    fixture.company_id,
    fixture.super_admin_id,
    fixture.super_admin_id
  );

  insert into public.finance_receipts (
    id,
    expense_id,
    storage_path,
    content_type,
    size_bytes,
    original_filename
  )
  values (
    fixture.receipt_id,
    fixture.expense_id,
    fixture.receipt_id::text,
    'application/pdf',
    1024,
    'synthetic-receipt.pdf'
  );

  insert into storage.objects (bucket_id, name)
  values (
    'quozira-finance-receipts',
    fixture.receipt_id::text
  );

  update public.finance_receipts
  set upload_status = 'ready',
      is_current = true
  where id = fixture.receipt_id;
end;
$setup$;

do $finance_access_boundary$
declare
  fixture record;
  admin_grant_denied boolean := false;
begin
  select * into fixture
  from pg_temp.finance_soft_fixture_ids;

  perform pg_temp.finance_soft_set_actor(fixture.super_admin_id, 'aal2');
  if not public.has_finance_access('view')
    or not public.has_finance_access('full') then
    raise exception 'FAIL: AAL2 Super Administrator lacks finance access.';
  end if;

  perform pg_temp.finance_soft_set_actor(fixture.accountant_id, 'aal2');
  if not public.has_finance_access('view')
    or not public.has_finance_access('full') then
    raise exception 'FAIL: AAL2 accountant lacks finance access.';
  end if;

  perform pg_temp.finance_soft_set_actor(fixture.view_user_id, 'aal2');
  if public.has_finance_access('view')
    or public.has_finance_access('full') then
    raise exception
      'FAIL: Administrator without an explicit finance grant gained access.';
  end if;

  begin
    insert into public.finance_access (user_id, access_level)
    values (fixture.view_user_id, 'view');
  exception when others then
    admin_grant_denied := true;
  end;
  if not admin_grant_denied then
    raise exception
      'FAIL: An administrator was granted finance access.';
  end if;

  perform pg_temp.finance_soft_set_actor(fixture.accountant_id, 'aal1');
  if public.has_finance_access('view')
    or public.has_finance_access('full') then
    raise exception 'FAIL: AAL1 accountant gained finance access.';
  end if;

  insert into pg_temp.finance_soft_test_results
  values (
    'Finance access is restricted to AAL2 Super Administrator and accountant',
    true,
    'AAL2 Super Administrator and accountant were allowed; ungranted administrator and AAL1 accountant were denied, and the grant trigger rejected the administrator.'
  );
end;
$finance_access_boundary$;

do $accountant_edit_and_void$
declare
  fixture record;
begin
  select * into fixture
  from pg_temp.finance_soft_fixture_ids;

  perform pg_temp.finance_soft_set_actor(
    fixture.accountant_id,
    'aal2'
  );

  update public.payments_received
  set amount = 110
  where id = fixture.payment_id
    and status = 'active';

  update public.payments_received
  set status = 'void',
      void_reason = 'Synthetic accountant void'
  where id = fixture.payment_id
    and status = 'active';

  if not exists (
    select 1
    from public.payments_received
    where id = fixture.payment_id
      and amount = 110
      and status = 'void'
      and void_reason = 'Synthetic accountant void'
      and voided_by = fixture.accountant_id
      and voided_at is not null
  ) then
    raise exception 'FAIL: Accountant could not edit and void a payment.';
  end if;

  perform pg_temp.finance_soft_set_actor(
    fixture.super_admin_id,
    'aal2'
  );
  perform public.restore_finance_payment(fixture.payment_id);

  insert into pg_temp.finance_soft_test_results
  values (
    'AAL2 accountant can edit and void',
    true,
    'Accountant edited and voided a payment; the AAL2 Super Administrator restored the fixture for later assertions.'
  );
end;
$accountant_edit_and_void$;

do $accountant_delete_denial$
declare
  fixture record;
  denied boolean := false;
begin
  select * into fixture
  from pg_temp.finance_soft_fixture_ids;

  perform pg_temp.finance_soft_set_actor(
    fixture.accountant_id,
    'aal2'
  );

  begin
    perform public.soft_delete_finance_payment(
      fixture.payment_id,
      'Synthetic accountant delete attempt'
    );
  exception when others then
    denied := true;
  end;

  if not denied then
    raise exception 'FAIL: Accountant soft-deleted a payment.';
  end if;

  insert into pg_temp.finance_soft_test_results
  values (
    'Accountant cannot soft-delete',
    true,
    'The Super Administrator-only delete function raised.'
  );
end;
$accountant_delete_denial$;

do $view_edit_delete_denial$
declare
  fixture record;
  edit_denied boolean := false;
  delete_denied boolean := false;
  affected_rows bigint;
begin
  select * into fixture
  from pg_temp.finance_soft_fixture_ids;

  perform pg_temp.finance_soft_set_actor(
    fixture.view_user_id,
    'aal2'
  );

  begin
    update public.payments_received
    set amount = 101
    where id = fixture.payment_id;
  exception when others then
    edit_denied := true;
  end;
  get diagnostics affected_rows = row_count;
  if affected_rows = 0 then
    edit_denied := true;
  end if;

  begin
    perform public.soft_delete_finance_payment(
      fixture.payment_id,
      'Synthetic view-user delete attempt'
    );
  exception when others then
    delete_denied := true;
  end;

  if not edit_denied or not delete_denied then
    raise exception
      'FAIL: View-only user edited or deleted a finance record.';
  end if;

  insert into pg_temp.finance_soft_test_results
  values (
    'Unapproved administrator cannot edit or delete',
    true,
    'Both direct edit and delete function paths were denied.'
  );
end;
$view_edit_delete_denial$;

do $aal1_and_restore_denials$
declare
  fixture record;
  delete_denied boolean := false;
  restore_denied boolean := false;
begin
  select * into fixture
  from pg_temp.finance_soft_fixture_ids;

  perform pg_temp.finance_soft_set_actor(
    fixture.super_admin_id,
    'aal1'
  );

  begin
    perform public.soft_delete_finance_payment(
      fixture.payment_id,
      'Synthetic AAL1 delete attempt'
    );
  exception when others then
    delete_denied := true;
  end;

  begin
    perform public.restore_finance_payment(fixture.payment_id);
  exception when others then
    restore_denied := true;
  end;

  if not delete_denied or not restore_denied then
    raise exception
      'FAIL: AAL1 Super Administrator deleted or restored.';
  end if;

  insert into pg_temp.finance_soft_test_results
  values (
    'AAL1 Super Administrator cannot delete or restore',
    true,
    'Both RPCs require is_super_admin_aal2.'
  );
end;
$aal1_and_restore_denials$;

do $soft_delete_restore$
declare
  fixture record;
  total_before numeric;
  total_after_delete numeric;
  export_id uuid;
  audit_text text;
begin
  select * into fixture
  from pg_temp.finance_soft_fixture_ids;

  perform pg_temp.finance_soft_set_actor(
    fixture.super_admin_id,
    'aal2'
  );

  select sum(amount)
  into total_before
  from public.payments_received
  where id = fixture.payment_id
    and deleted_at is null
    and status = 'active';

  perform public.soft_delete_finance_payment(
    fixture.payment_id,
    'Synthetic approved soft deletion'
  );

  select coalesce(sum(amount), 0)
  into total_after_delete
  from public.payments_received
  where id = fixture.payment_id
    and deleted_at is null
    and status = 'active';

  if total_after_delete <> 0 then
    raise exception
      'FAIL: Deleted payment remained in the totals query.';
  end if;

  select public.log_finance_export(
    'payments',
    current_date,
    current_date,
    false,
    true
  ) into export_id;

  select
    to_jsonb(log_row)::text
  into audit_text
  from public.audit_logs as log_row
  where log_row.id = export_id;

  if audit_text not ilike '%include_deleted%'
    or audit_text not ilike '%true%' then
    raise exception
      'FAIL: Export audit did not record include_deleted.';
  end if;

  perform public.restore_finance_payment(fixture.payment_id);

  if not exists (
    select 1
    from public.payments_received
    where id = fixture.payment_id
      and deleted_at is null
      and deleted_by is null
      and deletion_reason is null
      and deleted_status is null
      and status = 'active'
  ) then
    raise exception
      'FAIL: Restored payment did not return to active status.';
  end if;

  insert into pg_temp.finance_soft_test_results
  values (
    'Deleted totals exclude, export audits include_deleted, restore returns prior status',
    true,
    'Deleted payment was absent from totals and restored to active.'
  );
end;
$soft_delete_restore$;

do $void_restore$
declare
  fixture record;
begin
  select * into fixture
  from pg_temp.finance_soft_fixture_ids;

  perform pg_temp.finance_soft_set_actor(
    fixture.super_admin_id,
    'aal2'
  );

  update public.payments_received
  set status = 'void',
      void_reason = 'Synthetic void reason',
      voided_by = fixture.super_admin_id,
      voided_at = now()
  where id = fixture.payment_id
    and deleted_at is null
    and status = 'active';

  perform public.restore_finance_payment(fixture.payment_id);

  if not exists (
    select 1
    from public.payments_received
    where id = fixture.payment_id
      and status = 'active'
      and void_reason is null
      and voided_by is null
      and voided_at is null
  ) then
    raise exception
      'FAIL: Voided payment was not restored to active.';
  end if;

  insert into pg_temp.finance_soft_test_results
  values (
    'Voided record restore works',
    true,
    'Super Administrator restored void status to active.'
  );
end;
$void_restore$;

do $deleted_void_prior_status$
declare
  fixture record;
begin
  select * into fixture
  from pg_temp.finance_soft_fixture_ids;

  perform pg_temp.finance_soft_set_actor(
    fixture.super_admin_id,
    'aal2'
  );

  update public.payments_received
  set status = 'void',
      void_reason = 'Synthetic prior void',
      voided_by = fixture.super_admin_id,
      voided_at = now()
  where id = fixture.payment_id
    and deleted_at is null
    and status = 'active';

  perform public.soft_delete_finance_payment(
    fixture.payment_id,
    'Synthetic delete of prior-void record'
  );

  perform public.restore_finance_payment(fixture.payment_id);

  if not exists (
    select 1
    from public.payments_received
    where id = fixture.payment_id
      and deleted_at is null
      and status = 'void'
      and void_reason = 'Synthetic prior void'
  ) then
    raise exception
      'FAIL: Deleted voided record did not restore to void.';
  end if;

  insert into pg_temp.finance_soft_test_results
  values (
    'Deleted record restores to prior void status',
    true,
    'deleted_status preserved void and restoration returned void.'
  );
end;
$deleted_void_prior_status$;

do $hard_delete_and_audit$
declare
  fixture record;
  delete_denied boolean := false;
  audit_text text;
begin
  select * into fixture
  from pg_temp.finance_soft_fixture_ids;

  perform pg_temp.finance_soft_set_actor(
    fixture.super_admin_id,
    'aal2'
  );

  begin
    delete from public.payments_received
    where id = fixture.payment_id;
  exception when others then
    delete_denied := true;
  end;

  if not delete_denied then
    raise exception 'FAIL: A hard DELETE succeeded.';
  end if;

  if has_table_privilege(
    'authenticated',
    'public.payments_received',
    'DELETE'
  ) or has_table_privilege(
    'authenticated',
    'public.expenses',
    'DELETE'
  ) or has_table_privilege(
    'authenticated',
    'public.finance_receipts',
    'DELETE'
  ) then
    raise exception 'FAIL: authenticated has a finance DELETE grant.';
  end if;

  perform public.soft_delete_finance_expense(
    fixture.expense_id,
    'Synthetic expense deletion'
  );

  select
    coalesce(
      to_jsonb(log_row.old_data)::text,
      ''
    ) || coalesce(
      to_jsonb(log_row.new_data)::text,
      ''
    )
  into audit_text
  from public.audit_logs as log_row
  where log_row.action = 'finance.expense.deleted'
    and log_row.entity_id = fixture.expense_id
  order by log_row.created_at desc
  limit 1;

  if audit_text ilike '%PRIVATE-NOTE-FIXTURE%'
    or audit_text ilike '%PRIVATE-REFERENCE-FIXTURE%'
    or audit_text ilike '%PRIVATE-INVOICE-FIXTURE%'
    or audit_text ilike '%reference%' then
    raise exception
      'FAIL: Audit snapshot exposed prohibited free-text fields.';
  end if;

  insert into pg_temp.finance_soft_test_results
  values (
    'Hard DELETE denied and audit snapshots omit notes/references',
    true,
    'The existing prevention trigger remained effective and snapshots omitted note/reference text.'
  );
end;
$hard_delete_and_audit$;

do $deleted_receipt_access$
declare
  fixture record;
  accountant_allowed boolean;
  aal1_super_admin_allowed boolean;
  aal2_super_admin_allowed boolean;
begin
  select * into fixture
  from pg_temp.finance_soft_fixture_ids;

  perform pg_temp.finance_soft_set_actor(
    fixture.super_admin_id,
    'aal2'
  );
  if not exists (
    select 1
    from public.expenses
    where id = fixture.expense_id
      and deleted_at is not null
  ) then
    raise exception 'FAIL: The receipt fixture expense is not deleted.';
  end if;

  perform pg_temp.finance_soft_set_actor(
    fixture.accountant_id,
    'aal2'
  );
  select public.log_finance_receipt_download(fixture.receipt_id)
  into accountant_allowed;

  perform pg_temp.finance_soft_set_actor(
    fixture.super_admin_id,
    'aal1'
  );
  select public.log_finance_receipt_download(fixture.receipt_id)
  into aal1_super_admin_allowed;

  perform pg_temp.finance_soft_set_actor(
    fixture.super_admin_id,
    'aal2'
  );
  select public.log_finance_receipt_download(fixture.receipt_id)
  into aal2_super_admin_allowed;

  if accountant_allowed
    or aal1_super_admin_allowed
    or not aal2_super_admin_allowed then
    raise exception
      'FAIL: Deleted receipt access was not limited to an AAL2 Super Administrator.';
  end if;

  insert into pg_temp.finance_soft_test_results
  values (
    'Deleted expense receipt is restricted to AAL2 Super Administrator',
    true,
    'Accountant and AAL1 Super Administrator were denied; AAL2 Super Administrator was allowed.'
  );
end;
$deleted_receipt_access$;

select test_name, passed, details
from pg_temp.finance_soft_test_results
order by test_name;

rollback;
