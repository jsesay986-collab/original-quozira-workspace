begin;

select set_config('staff_work_tracking.local_only_test', 'on', false);

select
  'attendance table has row-level security' as test_name,
  coalesce((
    select relation.relrowsecurity
    from pg_catalog.pg_class as relation
    join pg_catalog.pg_namespace as namespace
      on namespace.oid = relation.relnamespace
    where namespace.nspname = 'public'
      and relation.relname = 'staff_attendance_sessions'
  ), false) as passed
union all
select
  'work timer table has row-level security',
  coalesce((
    select relation.relrowsecurity
    from pg_catalog.pg_class as relation
    join pg_catalog.pg_namespace as namespace
      on namespace.oid = relation.relnamespace
    where namespace.nspname = 'public'
      and relation.relname = 'staff_work_timers'
  ), false)
union all
select
  'attendance enforces one open session per staff member',
  exists (
    select 1
    from pg_catalog.pg_indexes
    where schemaname = 'public'
      and indexname = 'staff_attendance_one_open_session_uidx'
      and indexdef like '%UNIQUE%'
  )
union all
select
  'work timers enforce one active timer per staff member',
  exists (
    select 1
    from pg_catalog.pg_indexes
    where schemaname = 'public'
      and indexname = 'staff_work_timers_one_active_per_employee_uidx'
      and indexdef like '%UNIQUE%'
  )
union all
select
  'authenticated users cannot directly insert attendance rows',
  not has_table_privilege(
    'authenticated',
    'public.staff_attendance_sessions',
    'INSERT'
  )
union all
select
  'authenticated users cannot directly insert work timers',
  not has_table_privilege(
    'authenticated',
    'public.staff_work_timers',
    'INSERT'
  )
union all
select
  'attendance RPC is executable by authenticated users',
  has_function_privilege(
    'authenticated',
    'public.start_staff_attendance()',
    'EXECUTE'
  )
union all
select
  'package invoice RPC is executable by authenticated users',
  has_function_privilege(
    'authenticated',
    'public.create_client_service_package_invoice(uuid,uuid,numeric,text,date,date,date,uuid,text)',
    'EXECUTE'
  )
union all
select
  'timer stop atomically records time entries',
  position('insert into public.time_entries' in lower(pg_get_functiondef(
    'public.stop_staff_work_timer(uuid)'::regprocedure
  ))) > 0
union all
select
  'paid invoices activate linked service packages',
  exists (
    select 1
    from pg_catalog.pg_trigger as trigger
    join pg_catalog.pg_class as relation
      on relation.oid = trigger.tgrelid
    where relation.relname = 'invoices'
      and trigger.tgname = 'invoices_activate_paid_service_package'
      and not trigger.tgisinternal
  )
union all
select
  'service usage includes cycle and subscription identity',
  pg_get_function_result(
    'public.client_monthly_service_usage(date)'::regprocedure
  ) like '%subscription_id uuid%'
  and pg_get_function_result(
    'public.client_monthly_service_usage(date)'::regprocedure
  ) like '%billing_cycle text%'
union all
select
  'timer hours retain four decimal places',
  (
    select numeric_scale = 4
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'time_entries'
      and column_name = 'hours'
  )
union all
select
  'invoice notifications support billing preferences',
  exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'notification_preferences'
      and column_name = 'billing_updates'
  )
  and exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'notifications_type_check'
      and pg_get_constraintdef(oid) like '%invoice_issued%'
  )
union all
select
  'client usage counts active timers and refreshes remaining hours',
  pg_get_functiondef(
    'public.client_monthly_service_usage(date)'::regprocedure
  ) like '%staff_work_timers%'
  and pg_get_functiondef(
    'public.client_monthly_service_usage(date)'::regprocedure
  ) like '%statement_timestamp%'
  and pg_get_function_result(
    'public.client_monthly_service_usage(date)'::regprocedure
  ) like '%has_active_timer boolean%'
union all
select
  'payment proof metadata has row-level security',
  coalesce((
    select relation.relrowsecurity
    from pg_catalog.pg_class as relation
    join pg_catalog.pg_namespace as namespace
      on namespace.oid = relation.relnamespace
    where namespace.nspname = 'public'
      and relation.relname = 'invoice_payment_claim_attachments'
  ), false)
union all
select
  'authenticated users cannot directly insert payment proof metadata',
  not has_table_privilege(
    'authenticated',
    'public.invoice_payment_claim_attachments',
    'INSERT'
  )
union all
select
  'payment proof bucket is private and enforces MIME and size limits',
  exists (
    select 1
    from storage.buckets
    where id = 'quozira-invoice-payment-proofs'
      and public = false
      and file_size_limit = 4194304
      and allowed_mime_types @> array[
        'application/pdf', 'image/jpeg', 'image/png'
      ]::text[]
  )
union all
select
  'browser Storage access to payment proof objects is denied',
  exists (
    select 1
    from pg_catalog.pg_policy
    where polrelid = 'storage.objects'::regclass
      and polname = 'invoice_payment_proofs_no_browser_access'
      and polpermissive = false
  );

rollback;
