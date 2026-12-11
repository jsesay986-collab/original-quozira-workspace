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
  );

rollback;
