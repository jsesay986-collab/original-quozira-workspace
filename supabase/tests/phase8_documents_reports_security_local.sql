-- Local-only Phase 8 documents/report migration test.
begin;

do $local_only_guard$
begin
  if current_setting('phase8.local_only_test', true) is distinct from 'on' then
    raise exception 'Stopped: this test is restricted to the local PGlite runner.';
  end if;
end;
$local_only_guard$;

create temporary table phase8_assertions (
  test_name text primary key,
  passed boolean not null
) on commit drop;

insert into phase8_assertions
select 'Documents table exists',
  to_regclass('public.client_documents') is not null;

insert into phase8_assertions
select 'Document versions table exists',
  to_regclass('public.client_document_versions') is not null;

insert into phase8_assertions
select 'Both document tables have RLS',
  (
    select count(*)
    from pg_catalog.pg_class relation
    join pg_catalog.pg_namespace namespace
      on namespace.oid = relation.relnamespace
    where namespace.nspname = 'public'
      and relation.relname in (
        'client_documents',
        'client_document_versions'
      )
      and relation.relrowsecurity
  ) = 2;

insert into phase8_assertions
select 'Private document bucket exists',
  exists (
    select 1
    from storage.buckets
    where id = 'quozira-client-documents'
      and public = false
      and file_size_limit = 10485760
  );

insert into phase8_assertions
select 'Document bucket MIME types are restricted',
  exists (
    select 1
    from storage.buckets
    where id = 'quozira-client-documents'
      and array_length(allowed_mime_types, 1) = 5
  );

insert into phase8_assertions
select 'Browser Storage policy exists',
  exists (
    select 1
    from pg_catalog.pg_policy
    where polrelid = 'storage.objects'::regclass
      and polname = 'client_documents_no_browser_access'
  );

insert into phase8_assertions
select 'Scope guard trigger exists',
  exists (
    select 1
    from pg_catalog.pg_trigger
    where tgrelid = 'public.client_documents'::regclass
      and tgname = 'client_documents_scope_guard'
      and not tgisinternal
  );

insert into phase8_assertions
select 'Anonymous document access is revoked',
  not has_table_privilege('anon', 'public.client_documents', 'SELECT')
  and not has_table_privilege('anon', 'public.client_document_versions', 'SELECT');

select test_name, passed
from phase8_assertions
order by test_name;

rollback;
