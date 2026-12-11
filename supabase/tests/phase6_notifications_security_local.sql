-- Local-only Phase 6 notification migration test.
begin;

do $local_only_guard$
begin
  if current_setting('phase6.local_only_test', true) is distinct from 'on' then
    raise exception 'Stopped: this test is restricted to the local PGlite runner.';
  end if;
end;
$local_only_guard$;

create temporary table phase6_assertions (
  test_name text primary key,
  passed boolean not null
) on commit drop;

insert into phase6_assertions
select 'Notifications table exists',
  to_regclass('public.notifications') is not null;

insert into phase6_assertions
select 'Notification preferences table exists',
  to_regclass('public.notification_preferences') is not null;

insert into phase6_assertions
select 'Email attempts table exists',
  to_regclass('public.email_attempts') is not null;

insert into phase6_assertions
select 'Notifications RLS is enabled',
  exists (
    select 1
    from pg_catalog.pg_class relation
    join pg_catalog.pg_namespace namespace on namespace.oid = relation.relnamespace
    where namespace.nspname = 'public'
      and relation.relname = 'notifications'
      and relation.relrowsecurity
  );

insert into phase6_assertions
select 'Preferences RLS is enabled',
  exists (
    select 1
    from pg_catalog.pg_class relation
    join pg_catalog.pg_namespace namespace on namespace.oid = relation.relnamespace
    where namespace.nspname = 'public'
      and relation.relname = 'notification_preferences'
      and relation.relrowsecurity
  );

insert into phase6_assertions
select 'Email attempts RLS is enabled',
  exists (
    select 1
    from pg_catalog.pg_class relation
    join pg_catalog.pg_namespace namespace on namespace.oid = relation.relnamespace
    where namespace.nspname = 'public'
      and relation.relname = 'email_attempts'
      and relation.relrowsecurity
  );

insert into phase6_assertions
select 'Ticket notification trigger exists',
  exists (
    select 1
    from pg_catalog.pg_trigger
    where tgrelid = 'public.tickets'::regclass
      and tgname = 'tickets_notification'
      and not tgisinternal
  );

insert into phase6_assertions
select 'Work-request notification trigger exists',
  exists (
    select 1
    from pg_catalog.pg_trigger
    where tgrelid = 'public.work_requests'::regclass
      and tgname = 'work_requests_notification'
      and not tgisinternal
  );

insert into phase6_assertions
select 'Staff mailbox table exists',
  to_regclass('public.staff_email_mailboxes') is not null;

insert into phase6_assertions
select 'Staff mailbox RLS is enabled',
  exists (
    select 1
    from pg_catalog.pg_class relation
    join pg_catalog.pg_namespace namespace on namespace.oid = relation.relnamespace
    where namespace.nspname = 'public'
      and relation.relname = 'staff_email_mailboxes'
      and relation.relrowsecurity
  );

insert into phase6_assertions
select 'Staff mailbox is service-role only',
  has_table_privilege('service_role', 'public.staff_email_mailboxes', 'select')
  and not has_table_privilege('authenticated', 'public.staff_email_mailboxes', 'select')
  and not exists (
    select 1
    from pg_catalog.pg_policy policy
    where policy.polrelid = 'public.staff_email_mailboxes'::regclass
  );

insert into phase6_assertions
select 'Manual email attempts can identify the sender',
  exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'email_attempts'
      and column_name = 'sender_profile_id'
  );

insert into phase6_assertions
select 'Manual staff email template is allowed',
  exists (
    select 1
    from pg_catalog.pg_constraint
    where conrelid = 'public.email_attempts'::regclass
      and conname = 'email_attempts_template_type_check'
      and pg_get_constraintdef(oid) like '%manual_staff_email%'
  );

select test_name, passed
from phase6_assertions
order by test_name;

rollback;
