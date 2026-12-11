begin;

select set_config('staff_work_tracking.local_only_test', 'on', false);

insert into auth.users (id, email, aud, role, email_confirmed_at)
values (
  '00000000-0000-0000-0000-000000000101',
  'finance-test@example.invalid',
  'authenticated',
  'authenticated',
  now()
), (
  '00000000-0000-0000-0000-000000000105',
  'document-test@example.invalid',
  'authenticated',
  'authenticated',
  now()
);

insert into public.profiles (id, email, full_name, role, status)
values (
  '00000000-0000-0000-0000-000000000101',
  'finance-test@example.invalid',
  'Finance Migration Test',
  'super_admin',
  'active'
), (
  '00000000-0000-0000-0000-000000000105',
  'document-test@example.invalid',
  'Document Migration Test',
  'client',
  'active'
);

insert into public.clients (id, company_name)
values (
  '00000000-0000-0000-0000-000000000102',
  'Finance Migration Test Client'
);

insert into public.client_users (client_id, user_id)
values (
  '00000000-0000-0000-0000-000000000102',
  '00000000-0000-0000-0000-000000000105'
);

insert into public.invoices (
  id,
  invoice_number,
  client_id,
  status,
  issue_date,
  due_date,
  total,
  balance_due,
  created_by,
  updated_by
)
values (
  '00000000-0000-0000-0000-000000000103',
  'LOCAL-CLAIM-TEST',
  '00000000-0000-0000-0000-000000000102',
  'sent',
  current_date,
  current_date + 14,
  100,
  100,
  '00000000-0000-0000-0000-000000000101',
  '00000000-0000-0000-0000-000000000101'
);

insert into public.invoice_payment_claims (
  id,
  invoice_id,
  client_id,
  submitted_by,
  amount,
  payment_method,
  transaction_reference
)
values (
  '00000000-0000-0000-0000-000000000104',
  '00000000-0000-0000-0000-000000000103',
  '00000000-0000-0000-0000-000000000102',
  '00000000-0000-0000-0000-000000000101',
  40,
  'bank_transfer',
  'LOCAL-TEST-REFERENCE'
);

select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-0000-0000-000000000101',
  false
);
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
select public.review_invoice_payment_claim(
  '00000000-0000-0000-0000-000000000104',
  'approved',
  null
);
select public.review_invoice_payment_claim(
  '00000000-0000-0000-0000-000000000104',
  'approved',
  null
);

insert into public.client_documents (
  id,
  client_id,
  title,
  category,
  visibility,
  uploaded_by
)
values (
  '00000000-0000-0000-0000-000000000106',
  '00000000-0000-0000-0000-000000000102',
  'Local Notification Test',
  'report',
  'internal',
  '00000000-0000-0000-0000-000000000101'
);

insert into public.client_document_versions (
  document_id,
  version_number,
  storage_path,
  original_filename,
  content_type,
  size_bytes,
  uploaded_by
)
values (
  '00000000-0000-0000-0000-000000000106',
  1,
  'local-notification-test/version-1.pdf',
  'version-1.pdf',
  'application/pdf',
  100,
  '00000000-0000-0000-0000-000000000101'
);

update public.client_documents
   set visibility = 'client_visible'
 where id = '00000000-0000-0000-0000-000000000106';

insert into public.client_document_versions (
  document_id,
  version_number,
  storage_path,
  original_filename,
  content_type,
  size_bytes,
  uploaded_by
)
values (
  '00000000-0000-0000-0000-000000000106',
  2,
  'local-notification-test/version-2.pdf',
  'version-2.pdf',
  'application/pdf',
  100,
  '00000000-0000-0000-0000-000000000101'
);

insert into public.notification_preferences (
  recipient_id,
  document_updates
)
values (
  '00000000-0000-0000-0000-000000000105',
  false
);

insert into public.client_document_versions (
  document_id,
  version_number,
  storage_path,
  original_filename,
  content_type,
  size_bytes,
  uploaded_by
)
values (
  '00000000-0000-0000-0000-000000000106',
  3,
  'local-notification-test/version-3.pdf',
  'version-3.pdf',
  'application/pdf',
  100,
  '00000000-0000-0000-0000-000000000101'
);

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
  )
union all
select
  'claim approval updates the invoice and creates exactly one payment',
  exists (
    select 1
    from public.invoices
    where id = '00000000-0000-0000-0000-000000000103'
      and status = 'partial'
      and amount_paid = 40
      and balance_due = 60
  )
  and (
    select count(*)
    from public.payments_received
    where invoice_reference = 'LOCAL-CLAIM-TEST'
  ) = 1
  and exists (
    select 1
    from public.invoice_payment_claims
    where id = '00000000-0000-0000-0000-000000000104'
      and status = 'approved'
  )
  and (
    select count(*)
    from public.audit_logs
    where entity_id = '00000000-0000-0000-0000-000000000104'
      and action = 'finance.invoice_payment_claim_approved'
  ) = 1
union all
select
  'visible document and new version notify active clients; disabled preference suppresses later notices',
  (
    select count(*)
    from public.notifications
    where recipient_id = '00000000-0000-0000-0000-000000000105'
      and entity_type = 'client_document'
      and entity_id = '00000000-0000-0000-0000-000000000106'
      and type = 'document_available'
  ) = 2
union all
select
  'auth rate-limit RPC is service-role only',
  has_function_privilege(
    'service_role',
    'public.consume_auth_action_rate_limit(text,text,integer,integer)',
    'EXECUTE'
  )
  and not has_function_privilege(
    'authenticated',
    'public.consume_auth_action_rate_limit(text,text,integer,integer)',
    'EXECUTE'
  )
union all
select
  'auth rate limit blocks attempts after the configured threshold',
  coalesce((
    with first_try as materialized (
      select public.consume_auth_action_rate_limit(
        'login', repeat('e', 64), 2, 60
      ) as allowed
    ),
    second_try as materialized (
      select public.consume_auth_action_rate_limit(
        'login', repeat('e', 64), 2, 60
      ) as allowed
      from first_try
      where first_try.allowed
    ),
    third_try as materialized (
      select public.consume_auth_action_rate_limit(
        'login', repeat('e', 64), 2, 60
      ) as allowed
      from second_try
      where second_try.allowed
    )
    select
      (select allowed from first_try)
      and (select allowed from second_try)
      and not coalesce((select allowed from third_try), false)
  ), false)
union all
select
  'claim review RPC is authenticated-only',
  has_function_privilege(
    'authenticated',
    'public.review_invoice_payment_claim(uuid,text,text)',
    'EXECUTE'
  )
  and not has_function_privilege(
    'service_role',
    'public.review_invoice_payment_claim(uuid,text,text)',
    'EXECUTE'
  )
union all
select
  'attendance RPCs require AAL2',
  position('aal2' in lower(pg_get_functiondef(
    'public.start_staff_attendance()'::regprocedure
  ))) > 0
  and position('aal2' in lower(pg_get_functiondef(
    'public.end_staff_attendance(uuid)'::regprocedure
  ))) > 0
union all
select
  'document notifications support client preference and visibility trigger',
  exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'notification_preferences'
      and column_name = 'document_updates'
  )
  and exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'notifications_type_check'
      and pg_get_constraintdef(oid) like '%document_available%'
  )
  and exists (
    select 1
    from pg_catalog.pg_trigger
    where tgname = 'client_document_versions_notify_client'
      and not tgisinternal
  )
union all
select
  'client-visible projects default to hidden',
  exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'projects'
      and column_name = 'client_visible'
      and column_default = 'false'
      and is_nullable = 'NO'
  )
union all
select
  'audit payload redaction removes sensitive nested fields',
  public.redact_audit_payload(
    '{"email":"private@example.invalid","nested":[{"phone":"private","safe":"kept"}]}'::jsonb
  ) = '{"nested":[{"safe":"kept"}]}'::jsonb
union all
select
  'staff contact visibility is constrained off',
  exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'profiles_staff_contact_private'
      and conrelid = 'public.profiles'::regclass
  );

rollback;
