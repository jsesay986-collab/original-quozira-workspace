-- Local-only Phase 5 attachment migration test.
-- The runner must set phase5_attachments.local_only_test=on.
begin;

do $local_only_guard$
begin
  if current_setting('phase5_attachments.local_only_test', true) is distinct from 'on' then
    raise exception 'Stopped: this test is restricted to the local PGlite runner.';
  end if;
end;
$local_only_guard$;

create temporary table phase5_attachment_assertions (
  test_name text primary key,
  passed boolean not null
) on commit drop;

insert into phase5_attachment_assertions
select
  'Attachment table exists',
  to_regclass('public.ticket_attachments') is not null;

insert into phase5_attachment_assertions
select
  'Attachment table RLS is enabled',
  exists (
    select 1
    from pg_catalog.pg_class as relation
    join pg_catalog.pg_namespace as namespace
      on namespace.oid = relation.relnamespace
    where namespace.nspname = 'public'
      and relation.relname = 'ticket_attachments'
      and relation.relrowsecurity
  );

insert into phase5_attachment_assertions
select
  'Attachment table is not granted to authenticated',
  not has_table_privilege(
    'authenticated',
    'public.ticket_attachments',
    'SELECT'
  );

insert into phase5_attachment_assertions
select
  'Attachment table has service-role access',
  has_table_privilege(
    'service_role',
    'public.ticket_attachments',
    'SELECT'
  )
  and has_table_privilege(
    'service_role',
    'public.ticket_attachments',
    'INSERT'
  );

insert into phase5_attachment_assertions
select
  'Private attachment bucket exists',
  exists (
    select 1
    from storage.buckets
    where id = 'quozira-ticket-attachments'
      and name = 'Quozira Ticket Attachments'
      and public = false
      and file_size_limit = 5242880
  );

insert into phase5_attachment_assertions
select
  'Bucket restricts supported MIME types',
  exists (
    select 1
    from storage.buckets
    where id = 'quozira-ticket-attachments'
      and allowed_mime_types @> array[
        'application/pdf',
        'image/jpeg',
        'image/png'
      ]::text[]
      and array_length(allowed_mime_types, 1) = 3
  );

insert into phase5_attachment_assertions
select
  'Browser Storage policy is installed',
  exists (
    select 1
    from pg_catalog.pg_policy
    where polrelid = 'storage.objects'::regclass
      and polname = 'ticket_attachments_no_browser_access'
      and polpermissive = false
  );

insert into phase5_attachment_assertions
select
  'Attachment size constraint exists',
  exists (
    select 1
    from pg_catalog.pg_constraint
    where conrelid = 'public.ticket_attachments'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%size_bytes%'
  );

select test_name, passed
from phase5_attachment_assertions
order by test_name;

rollback;
