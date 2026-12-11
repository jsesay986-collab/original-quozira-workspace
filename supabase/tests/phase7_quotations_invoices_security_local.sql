-- Local-only Phase 7 document migration test.
begin;

do $local_only_guard$
begin
  if current_setting('phase7.local_only_test', true) is distinct from 'on' then
    raise exception 'Stopped: this test is restricted to the local PGlite runner.';
  end if;
end;
$local_only_guard$;

create temporary table phase7_assertions (
  test_name text primary key,
  passed boolean not null
) on commit drop;

insert into phase7_assertions
select 'Quotations table exists',
  to_regclass('public.quotations') is not null;

insert into phase7_assertions
select 'Invoices table exists',
  to_regclass('public.invoices') is not null;

insert into phase7_assertions
select 'Quotation items table exists',
  to_regclass('public.quotation_items') is not null;

insert into phase7_assertions
select 'Invoice items table exists',
  to_regclass('public.invoice_items') is not null;

insert into phase7_assertions
select 'All Phase 7 tables have RLS',
  (
    select count(*)
    from pg_catalog.pg_class relation
    join pg_catalog.pg_namespace namespace
      on namespace.oid = relation.relnamespace
    where namespace.nspname = 'public'
      and relation.relname in (
        'quotations',
        'quotation_items',
        'invoices',
        'invoice_items',
        'finance_document_sequences'
      )
      and relation.relrowsecurity
  ) = 5;

insert into phase7_assertions
select 'Anonymous document access is revoked',
  not has_table_privilege('anon', 'public.quotations', 'SELECT')
  and not has_table_privilege('anon', 'public.invoices', 'SELECT');

insert into phase7_assertions
select 'Document numbering function exists',
  to_regprocedure(
    'public.next_finance_document_number(text,text)'
  ) is not null;

insert into phase7_assertions
select 'Default document prefixes exist',
  exists (
    select 1
    from public.finance_document_sequences
    where document_type = 'quotation'
      and prefix = 'QUO'
  )
  and exists (
    select 1
    from public.finance_document_sequences
    where document_type = 'invoice'
      and prefix = 'INV'
  );

select test_name, passed
from phase7_assertions
order by test_name;

rollback;
