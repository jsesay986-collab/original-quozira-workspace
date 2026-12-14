# When I return: ordered checklist

## Current status (supersedes older checklist entries below)

### Purchasing & payables — APPLIED to hosted project, live behind flag

- Blueprint module 4 slice: `suppliers`, `supplier_payment_details` (finance-restricted bank details), `purchase_requests` (PR-YYYY-NNNNN numbering, draft→submitted→approved/rejected→ordered→received→closed), `supplier_bills` (AP with approval + duplicate-reference guard), `supplier_payments`, `purchasing_sequences`.
- `20261214020000_purchasing_payables.sql` applied to hosted project `lbwwriudfloititrlzae` via Management API on 2026-12-18. Two fixes were made to the draft before applying: granted `supplier_payment_details` table privileges to `authenticated` (RLS still restricts rows), and widened SELECT policies to include `has_finance_access('view')` so accountants can see suppliers/bills/payments.
- Tests: `npm run test:purchasing:local` (14/14) PGlite assertions.
- UI: `/admin/purchasing` (requests), `/admin/purchasing/bills` (bills + payments), `/admin/purchasing/suppliers` (directory + finance-only bank details) behind `PURCHASING_ENABLED=true` in `.env.local`.

### Executive dashboard — live (no migration needed)

- `/admin/executive` (admin/super_admin only, AAL2): revenue/collections, costs & cash, pipeline & delivery, people & operations, and a "needs attention" section — all figures computed from live records, grouped by currency, each linking to source pages.

### Office admin — APPLIED to hosted project, live behind flag

- Blueprint module 7 slice: `office_meetings`, `office_meeting_attendees` (RSVP), `office_assets`.
- `20261218000000_office_admin.sql` confirmed applied to hosted project `lbwwriudfloititrlzae` (all 3 tables + 12 RLS policies verified via Management API query on 2026-12-18). The migration's own preflight now correctly refuses re-application.
- Tests: `npm run test:office-admin:local` (16/16) PGlite assertions.
- UI: `/admin/office` (meetings: schedule, invite, RSVP, complete/cancel) and `/admin/office/assets` (asset register) behind `OFFICE_ADMIN_ENABLED=true` in `.env.local`. Office nav items added to admin layout.
- `npx tsc --noEmit`, eslint, and `npm run build` all clean (87 routes).

### CRM pipeline — APPLIED to hosted project, live behind flag

- Blueprint gap-analysis module 1: `crm_leads`, `crm_opportunities`, `crm_activities`, `crm_contracts`.
- Migrations applied to hosted project `lbwwriudfloititrlzae` on 2026-12-15 via SQL Editor (owner-authorized, agent-driven): `20261214000000_crm_pipeline.sql`, `20261214010000_crm_contracts.sql`. Post-run verification query returned all 11 new tables.
- Tests: `npm run test:crm:local` (17/17) and `npm run test:crm-contracts:local` (12/12) PGlite assertions.
- Admin UI under `/admin/crm`; Sales nav group added. `CRM_ENABLED=true` in `.env.local` — restart `npm run dev` to see it.
- `supabase/migrations/20261214020000_purchasing_payables.sql` is a deferred unverified draft — purchasing postponed by owner. Do NOT apply.

### Bank/AR, HR leave, approvals — APPLIED to hosted project

- Migrations applied to hosted project `lbwwriudfloititrlzae` on 2026-12-15: `20261214030000_bank_accounts_ar_aging.sql`, `20261214040000_hr_leave.sql`, `20261214050000_approval_engine.sql`.
- Tests: `npm run test:bank-ar:local` (17/17), `npm run test:hr-leave:local` (14/14), `npm run test:approvals:local` (13/13).
- UI added 2026-12-15: `/admin/hr/leave` (balances, requests, manager approvals, leave types) and `/admin/approvals` (requests, decisions, admin rules). Both flags now `true` in `.env.local`; restart `npm run dev` to see the Workforce nav group.
- Bank CSV import: `20261215000000_bank_import_batches.sql` applied to hosted project; import UI lives on `/finance/bank` (finance-full users). Test: `npm run test:bank-import:local` (9/9).
- General ledger: `20261216000000_ledger_core.sql` applied to hosted project; UI at `/finance/ledger` behind `LEDGER_ENABLED=true` in `.env.local`. Test: `npm run test:ledger:local` (12/12).
- HR lifecycle: `20261217000000_hr_lifecycle.sql` applied to hosted project; UI at `/admin/hr/recruiting`, `/admin/hr/onboarding`, `/admin/hr/reviews` behind `HR_LIFECYCLE_ENABLED=true` in `.env.local`. Test: `npm run test:hr-lifecycle:local` (21/21).

### Projects and Tasks completion

- Implementation is local-only behind `PHASE4_ENABLED=false` or the existing local Phase 4 environment setting.
- Migration draft: `supabase/migrations/20261213220000_project_tasks_completion.sql`.
- Test: `supabase/tests/project_tasks_completion_security_local.sql`.
- Run: `npm run test:project-tasks-completion:local`.
- Passed 10/10 local PGlite assertions.
- Staff and client UI changes passed standalone TypeScript and the production build.
- Do not apply the migration or deploy until S1 review and explicit hosted approval.

### Portal quotation and payment-claim status

- Department and recurring billing work is local-only.
- `/admin/departments` is implemented behind `DEPARTMENTS_ENABLED=false`.
- `20261213010400_recurring_invoices.sql` is a draft only; no scheduled runner or hosted migration is present.

- `/portal/quotations` and the Portal Billing quotation navigation are implemented locally behind `PHASE7_ENABLED`.
- Create actions now use `sent` rather than `draft` for newly saved quotations and invoices, making them available to the owning client company through RLS.
- The client payment claim form now collects payment date, method and transaction/reference number.
- A draft additive migration at `20261213010300_portal_documents_and_payment_date.sql` adds the payment date, client quotation RLS, and approval handling that uses the submitted date.
- This migration is not applied. Lint and standalone TypeScript pass; production build passed and generated `/portal/quotations`.

### Departments and Routing — local draft, stop S1

- The addendum was saved unchanged to `docs/DEPARTMENTS_PLAN.md`.
- `DEPARTMENTS_ENABLED=false` was added to `.env.example` and the server-only helper is `src/lib/departments/availability.ts`.
- Draft migrations are:
  - `supabase/migrations/20261213010000_departments_routing.sql`
  - `supabase/migrations/20261213010100_departments_ticket_security.sql`
  - `supabase/migrations/20261213010200_departments_attachment_private.sql`
- The rollback-only test is `supabase/tests/departments_routing_security_local.sql`; run it with `npm run test:departments:local`.
- Local PGlite validation passed 12/12 assertions.
- No hosted migration was applied, no hosted object was changed, no email provider was connected, no mailbox credential was stored, and no website repository or website-chat project was touched.
- The Zoho planning map is `docs/ZOHO_MAILBOX_MAP.md`.
- Keep `DEPARTMENTS_ENABLED=false` until the migration drafts, test and hosted verification are approved under S1.

On 2026-12-09, after the owner's approval, the Phase 4 schema/RLS and catalogue-visibility SQL were applied to the configured hosted Supabase project. Read-only checks confirmed all seven Phase 4 tables have RLS, 21 policies and 14 triggers exist, and the core RPCs are present. The isolated local Phase 4 test passed 27/27 assertions. `PHASE4_ENABLED=true` is set in local `.env.local`; `.env.example` and deployment flags remain off. Authenticated hosted workflows remain unverified. Do not rerun the non-idempotent Phase 4 base migration; the project has no Supabase CLI migration ledger, so reconcile tracking before any future `db push`.

The remaining finance/profile SQL described below is still draft guidance and was not applied as part of the Phase 4 work. The Phase 4 instructions later in this historical checklist that say to keep its flag off or that its migration is unapplied are superseded by this status. Do not submit credentials or run draft SQL without reviewing the current project state.

Phase 5 support-ticket client/staff pages and server actions are implemented locally. After the owner's approval, a manually condensed equivalent of the checked-in base ticket migration (not byte-for-byte) was applied through the Supabase SQL Editor on 2026-12-10. Read-only checks confirmed all three ticket tables have RLS, six policies and four triggers exist, and the expected functions exist. Compare hosted definitions against the checked-in base migration before claiming exact parity. `PHASE5_ENABLED=true` is set only in local `.env.local`; `.env.example` and deployment flags remain off. The SQL Editor project has no CLI migration ledger, so reconcile tracking before any future `db push`; do not rerun the non-idempotent base migration. Private ticket attachment upload/download code and an additive migration are present locally. The owner approved applying the additive attachment migration, but the Supabase dashboard requires sign-in and no authenticated CLI or database connection is available in this workspace; the migration remains unapplied and the flag stays off. The separate chat-integration project was found locally: its existing code uses `chat_conversations`, `chat_messages`, and the `customer_email` field. The client Messages page reads/replies using the chat project's server-only service credential, but requires `CHAT_SUPABASE_URL`, `CHAT_SUPABASE_SERVICE_ROLE_KEY`, and `PHASE5_MESSAGES_ENABLED=true`; those credentials are not copied from the other project. No test records were inserted and no workflow tests were run at the owner's request.

Ticket attachments use a separate additive migration, `supabase/migrations/20261210010000_phase5_ticket_attachments.sql`. Do not enable `PHASE5_ATTACHMENTS_ENABLED` until that migration has been applied to the intended project and the schema/storage objects have been verified. The owner approved the migration, but do not attempt it until an authorized Supabase session or DB connection is available; never ask for secrets in chat. Website chat Messages remains gated until the separate chat project URL/service key are configured server-side and `PHASE5_MESSAGES_ENABLED=true` is explicitly set. The user asked that workflow tests be left to them.

The workspace copy of `docs/MASTER_BUILD_INSTRUCTIONS.md` was not present. The autonomous-block text available to the assistant ended mid-sentence after ?unassigned?; the missing text was not guessed. See `docs/DECISIONS.md` for recorded assumptions.

## Shared Supabase SQL Editor steps for migrations and rollback tests

1. Sign in to the Supabase Dashboard yourself and select the Quozira Workspace project (not the website-chat project).
2. In the left navigation, open **SQL Editor**. Choose **New query**.
3. In VS Code, open the exact file path listed below. Select the whole file, copy it, then paste it into the new SQL Editor query. Do not paste two migrations into one query.
4. Before running, confirm with your reviewer that this is the intended project and that the file has not already been applied.
5. Click **Run** once. For a migration, expect a green success result. For a rollback-only test, expect the named result rows before the final ROLLBACK.
6. If there is any error or a result differs from the exact expected outcome below, stop. Keep the related feature flag off, copy the full error/result to your reviewer, and do not rerun or manually delete data.
7. Run the separate read-only verification query shown for that section in a new SQL Editor query. Compare every value with the stated expected result.

For each rollback-only finance/profile test, synthetic rows are inside a transaction and the file ends in ROLLBACK. The test output itself is the result table. Afterward, the read-only cleanup query must report zero synthetic profiles. At the finance checkpoint, stop at **S1** and review the outcomes before proceeding.

## 1. Finance access: accountants only

**File:** `supabase/migrations/20261208223000_finance_access_accountants_only.sql`

**What and why:** Restricts AAL2 finance access to the Super Administrator and accountant role, and prevents granting finance access to other roles. It safely handles pre-existing accountant profiles without impersonating a database user.

**Click-by-click:** Use the shared SQL Editor steps above. For this file, open `supabase/migrations/20261208223000_finance_access_accountants_only.sql`, paste only this entire file into a fresh query, and click Run once. Reviewer approval and the owner's decision are required before any SQL is run.

### Complete SQL (copied from the draft file)

```sql
begin;

do $preflight$
begin
  if to_regclass('public.finance_access') is null
    or to_regclass('public.profiles') is null
    or to_regprocedure('public.current_user_role()') is null
    or to_regprocedure('public.has_finance_access(text)') is null then
    raise exception
      'Preflight failed: apply the foundation and finance-access migrations first.';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_enum as enum_value
    join pg_catalog.pg_type as enum_type
      on enum_type.oid = enum_value.enumtypid
    join pg_catalog.pg_namespace as enum_schema
      on enum_schema.oid = enum_type.typnamespace
    where enum_schema.nspname = 'public'
      and enum_type.typname = 'app_role'
      and enum_value.enumlabel = 'accountant'
  ) then
    raise exception
      'Preflight failed: public.app_role must include accountant.';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_trigger as trigger
    where trigger.tgrelid = 'public.finance_access'::regclass
      and trigger.tgname = 'finance_access_accountant_only'
      and not trigger.tgisinternal
  ) then
    raise exception
      'Preflight failed: finance_access_accountant_only already exists; inspect the prior migration state.';
  end if;
end;
$preflight$;

create or replace function public.has_finance_access(required_level text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor_role public.app_role;
begin
  if required_level is null
    or required_level not in ('view', 'full')
    or ((select auth.jwt()) ->> 'aal') is distinct from 'aal2' then
    return false;
  end if;

  actor_role := public.current_user_role();
  if actor_role = 'super_admin'::public.app_role then
    return true;
  end if;

  if actor_role = 'accountant'::public.app_role then
    return true;
  end if;

  return false;
end;
$$;

create function public.guard_accountant_only_finance_grants()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_role public.app_role;
begin
  if tg_op = 'UPDATE' and new.revoked_at is not null then
    return new;
  end if;

  select profile.role
  into target_role
  from public.profiles as profile
  where profile.id = new.user_id;

  if target_role is distinct from 'accountant'::public.app_role then
    raise exception 'Finance access can only be granted to accountants';
  end if;

  return new;
end;
$$;

create trigger finance_access_accountant_only
before insert or update on public.finance_access
for each row
execute function public.guard_accountant_only_finance_grants();

revoke all on function public.has_finance_access(text)
  from public, anon, authenticated, service_role;
grant execute on function public.has_finance_access(text)
  to authenticated;

revoke all on function public.guard_accountant_only_finance_grants()
  from public, anon, authenticated, service_role;

commit;
```

### Read-only verification query

```sql
SELECT
  has_function_privilege('authenticated', 'public.has_finance_access(text)', 'EXECUTE') AS authenticated_can_execute,
  NOT has_function_privilege('anon', 'public.has_finance_access(text)', 'EXECUTE') AS anon_denied,
  NOT has_function_privilege('service_role', 'public.has_finance_access(text)', 'EXECUTE') AS service_role_denied,
  EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger AS trigger
    WHERE trigger.tgrelid = 'public.finance_access'::regclass
      AND trigger.tgname = 'finance_access_accountant_only'
      AND NOT trigger.tgisinternal
  ) AS accountant_only_trigger_present;
```

**Exact expected result:** Exactly one row: authenticated_can_execute=true, anon_denied=true, service_role_denied=true, accountant_only_trigger_present=true.

**If it fails:** Stop and keep the flag off. Save the full error and query result for your reviewer. Do not rerun an already-successful migration, drop existing objects, or attempt manual cleanup. A preflight failure may mean the schema already has part or all of the migration; have the reviewer compare migration history before choosing a safe next step. For a rollback test error, use a fresh SQL Editor query to check whether the transaction was rolled back; never delete business rows to clean up a test.

**Flag afterward:** Keep FINANCE_SOFT_DELETE_ENABLED=false. This access migration must be followed by the soft-delete migration and test.

## 2. Finance soft-delete and restore

**File:** `supabase/migrations/20261208223100_finance_soft_delete_restore.sql`

**What and why:** Adds nullable deletion metadata and prior-status snapshots, restricts delete/restore to the AAL2 Super Administrator, preserves audit snapshots without free-text notes/references, audits include_deleted exports, restricts deleted-expense receipts, and revokes finance DELETE privileges.

**Click-by-click:** Use the shared SQL Editor steps above. For this file, open `supabase/migrations/20261208223100_finance_soft_delete_restore.sql`, paste only this entire file into a fresh query, and click Run once. Reviewer approval and the owner's decision are required before any SQL is run.

### Complete SQL (copied from the draft file)

```sql
begin;

do $preflight$
begin
  if to_regclass('public.payments_received') is null
    or to_regclass('public.expenses') is null
    or to_regclass('public.finance_receipts') is null
    or to_regclass('public.audit_logs') is null
    or to_regclass('public.profiles') is null
    or to_regprocedure('public.is_super_admin_aal2()') is null
    or to_regprocedure('public.has_finance_access(text)') is null
    or to_regprocedure('public.log_finance_export(text,date,date,boolean)') is null
    or to_regprocedure('public.log_finance_receipt_download(uuid)') is null
    or to_regprocedure('public.guard_finance_record_change()') is null
    or to_regprocedure('public.audit_finance_record_change()') is null then
    raise exception
      'Preflight failed: apply and verify the foundation and finance-record migrations first.';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_attribute as attribute
    where attribute.attrelid in (
      'public.payments_received'::regclass,
      'public.expenses'::regclass
    )
      and attribute.attname in (
        'deleted_at',
        'deleted_by',
        'deletion_reason',
        'deleted_status'
      )
      and not attribute.attisdropped
  ) then
    raise exception
      'Preflight failed: soft-delete columns already exist; inspect the prior migration state.';
  end if;

  if to_regprocedure('public.soft_delete_finance_payment(uuid,text)') is not null
    or to_regprocedure('public.restore_finance_payment(uuid)') is not null
    or to_regprocedure('public.soft_delete_finance_expense(uuid,text)') is not null
    or to_regprocedure('public.restore_finance_expense(uuid)') is not null
    or to_regprocedure('public.log_finance_export(text,date,date,boolean,boolean)') is not null then
    raise exception
      'Preflight failed: a soft-delete function already exists; inspect the prior migration state.';
  end if;
end;
$preflight$;

-- Existing rows remain normal active/void finance records. All new columns are
-- nullable, so the migration does not require backfill or fail on real data.
alter table public.payments_received
  add column deleted_at timestamptz,
  add column deleted_by uuid
    references public.profiles (id) on delete restrict,
  add column deletion_reason text,
  add column deleted_status text;

alter table public.payments_received
  add constraint payments_received_deletion_metadata_check
  check (
    (deleted_at is null)
      = (deleted_by is null)
    and (deleted_at is null)
      = (deletion_reason is null)
    and (deleted_at is null)
      = (deleted_status is null)
    and (
      deleted_status is null
      or deleted_status in ('active', 'void')
    )
    and (
      deletion_reason is null
      or length(trim(deletion_reason)) between 1 and 2000
    )
  );

alter table public.expenses
  add column deleted_at timestamptz,
  add column deleted_by uuid
    references public.profiles (id) on delete restrict,
  add column deletion_reason text,
  add column deleted_status text;

alter table public.expenses
  add constraint expenses_deletion_metadata_check
  check (
    (deleted_at is null)
      = (deleted_by is null)
    and (deleted_at is null)
      = (deletion_reason is null)
    and (deleted_at is null)
      = (deleted_status is null)
    and (
      deleted_status is null
      or deleted_status in ('active', 'void')
    )
    and (
      deletion_reason is null
      or length(trim(deletion_reason)) between 1 and 2000
    )
  );

create index payments_received_deleted_at_idx
  on public.payments_received (deleted_at)
  where deleted_at is not null;
create index expenses_deleted_at_idx
  on public.expenses (deleted_at)
  where deleted_at is not null;

revoke delete on table public.payments_received
  from public, anon, authenticated, service_role;
revoke delete on table public.expenses
  from public, anon, authenticated, service_role;
revoke delete on table public.finance_receipts
  from public, anon, authenticated, service_role;

create or replace function public.guard_finance_record_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  super_admin_access boolean := (select public.is_super_admin_aal2());
  deletion_fields text[] := array[
    'updated_by',
    'updated_at',
    'deleted_at',
    'deleted_by',
    'deletion_reason',
    'deleted_status'
  ];
begin
  if actor_id is null
    or not public.has_finance_access('full') then
    raise exception
      'Full AAL2 finance access is required to change finance records';
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'active'
      or new.void_reason is not null
      or new.voided_by is not null
      or new.voided_at is not null
      or new.deleted_at is not null
      or new.deleted_by is not null
      or new.deletion_reason is not null
      or new.deleted_status is not null then
      raise exception 'New finance records must start active';
    end if;

    new.created_by := actor_id;
    new.created_at := now();
    new.updated_by := actor_id;
    new.updated_at := now();
    return new;
  end if;

  if new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at then
    raise exception 'Finance record creation metadata is immutable';
  end if;

  -- Restore a soft-deleted record. Status is returned to deleted_status.
  if old.deleted_at is not null then
    if not super_admin_access
      or new.deleted_at is not null
      or new.deleted_by is not null
      or new.deletion_reason is not null
      or new.deleted_status is not null
      or new.status is distinct from old.deleted_status
      or (to_jsonb(new) - deletion_fields)
        is distinct from (to_jsonb(old) - deletion_fields) then
      raise exception
        'Deleted finance records can only be restored to their prior status by an AAL2 Super Administrator';
    end if;

    new.updated_by := actor_id;
    new.updated_at := now();
    return new;
  end if;

  -- Soft delete an unchanged active or void record.
  if new.deleted_at is not null then
    if not super_admin_access
      or new.deletion_reason is null
      or length(trim(new.deletion_reason)) = 0
      or (to_jsonb(new) - deletion_fields)
        is distinct from (to_jsonb(old) - deletion_fields) then
      raise exception
        'Only an AAL2 Super Administrator can soft-delete an unchanged record with a reason';
    end if;

    new.deleted_at := now();
    new.deleted_by := actor_id;
    new.deletion_reason := trim(new.deletion_reason);
    new.deleted_status := old.status;
    new.updated_by := actor_id;
    new.updated_at := now();
    return new;
  end if;

  -- Restore a voided record to active.
  if old.status = 'void' then
    if not super_admin_access
      or new.status <> 'active'
      or new.void_reason is not null
      or new.voided_by is not null
      or new.voided_at is not null
      or (to_jsonb(new) - array[
        'updated_by',
        'updated_at',
        'status',
        'void_reason',
        'voided_by',
        'voided_at'
      ]) is distinct from
         (to_jsonb(old) - array[
        'updated_by',
        'updated_at',
        'status',
        'void_reason',
        'voided_by',
        'voided_at'
      ]) then
      raise exception
        'Voided finance records can only be restored by an AAL2 Super Administrator';
    end if;

    new.updated_by := actor_id;
    new.updated_at := now();
    return new;
  end if;

  if old.status <> 'active' then
    raise exception 'Only active finance records can be edited';
  end if;

  new.updated_by := actor_id;
  new.updated_at := now();

  if new.status = 'void' then
    if new.void_reason is null
      or length(trim(new.void_reason)) = 0 then
      raise exception 'Voiding a finance record requires a reason';
    end if;
    new.void_reason := trim(new.void_reason);
    new.voided_by := actor_id;
    new.voided_at := now();
  elsif new.status = 'active' then
    if new.void_reason is not null then
      raise exception 'An active finance record cannot have a void reason';
    end if;
    new.voided_by := null;
    new.voided_at := null;
  else
    raise exception 'Unsupported finance record status';
  end if;

  return new;
end;
$$;

create or replace function public.audit_finance_record_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid;
  event_action text;
  event_entity text;
  old_values jsonb;
  new_values jsonb;
  omitted_fields text[];
begin
  if tg_table_name = 'payments_received' then
    event_entity := 'finance_payment';
    omitted_fields := array[
      'note',
      'reference',
      'invoice_reference'
    ];
  else
    event_entity := 'finance_expense';
    omitted_fields := array['note'];
  end if;

  if tg_op = 'INSERT' then
    event_action := 'finance.' ||
      case
        when tg_table_name = 'payments_received'
        then 'payment'
        else 'expense'
      end || '.created';
    old_values := null;
    new_values := to_jsonb(new) - omitted_fields;
    actor_id := new.created_by;
  else
    old_values := to_jsonb(old) - omitted_fields;
    new_values := to_jsonb(new) - omitted_fields;
    actor_id := new.updated_by;

    if old.deleted_at is null and new.deleted_at is not null then
      event_action := 'finance.' ||
        case
          when tg_table_name = 'payments_received'
          then 'payment'
          else 'expense'
        end || '.deleted';
    elsif old.deleted_at is not null and new.deleted_at is null then
      event_action := 'finance.' ||
        case
          when tg_table_name = 'payments_received'
          then 'payment'
          else 'expense'
        end || '.restored';
    elsif old.status = 'void' and new.status = 'active' then
      event_action := 'finance.' ||
        case
          when tg_table_name = 'payments_received'
          then 'payment'
          else 'expense'
        end || '.restored';
    elsif old.status = 'active' and new.status = 'void' then
      event_action := 'finance.' ||
        case
          when tg_table_name = 'payments_received'
          then 'payment'
          else 'expense'
        end || '.voided';
    else
      event_action := 'finance.' ||
        case
          when tg_table_name = 'payments_received'
          then 'payment'
          else 'expense'
        end || '.updated';
    end if;
  end if;

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    old_data,
    new_data
  )
  values (
    actor_id,
    event_action,
    event_entity,
    new.id,
    old_values,
    new_values
  );

  return new;
end;
$$;

create or replace function public.soft_delete_finance_payment(
  target_payment_id uuid,
  reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  affected_count integer;
begin
  if actor_id is null
    or not public.is_super_admin_aal2() then
    raise exception
      'Only an AAL2 Super Administrator can delete a finance record';
  end if;

  if reason is null
    or length(trim(reason)) not between 1 and 2000 then
    raise exception 'A deletion reason is required';
  end if;

  update public.payments_received
  set deleted_at = now(),
      deleted_by = actor_id,
      deletion_reason = trim(reason),
      deleted_status = status
  where id = target_payment_id
    and deleted_at is null;

  get diagnostics affected_count = row_count;
  if affected_count <> 1 then
    raise exception 'Payment not found or already deleted';
  end if;
end;
$$;

create or replace function public.restore_finance_payment(
  target_payment_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  affected_count integer;
begin
  if actor_id is null
    or not public.is_super_admin_aal2() then
    raise exception
      'Only an AAL2 Super Administrator can restore a finance record';
  end if;

  update public.payments_received
  set deleted_at = null,
      deleted_by = null,
      deletion_reason = null,
      deleted_status = null
  where id = target_payment_id
    and deleted_at is not null;

  get diagnostics affected_count = row_count;
  if affected_count = 1 then
    return;
  end if;

  update public.payments_received
  set status = 'active',
      void_reason = null,
      voided_by = null,
      voided_at = null
  where id = target_payment_id
    and deleted_at is null
    and status = 'void';

  get diagnostics affected_count = row_count;
  if affected_count <> 1 then
    raise exception 'Payment is neither deleted nor voided';
  end if;
end;
$$;

create or replace function public.soft_delete_finance_expense(
  target_expense_id uuid,
  reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  affected_count integer;
begin
  if actor_id is null
    or not public.is_super_admin_aal2() then
    raise exception
      'Only an AAL2 Super Administrator can delete a finance record';
  end if;

  if reason is null
    or length(trim(reason)) not between 1 and 2000 then
    raise exception 'A deletion reason is required';
  end if;

  update public.expenses
  set deleted_at = now(),
      deleted_by = actor_id,
      deletion_reason = trim(reason),
      deleted_status = status
  where id = target_expense_id
    and deleted_at is null;

  get diagnostics affected_count = row_count;
  if affected_count <> 1 then
    raise exception 'Expense not found or already deleted';
  end if;
end;
$$;

create or replace function public.restore_finance_expense(
  target_expense_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  affected_count integer;
begin
  if actor_id is null
    or not public.is_super_admin_aal2() then
    raise exception
      'Only an AAL2 Super Administrator can restore a finance record';
  end if;

  update public.expenses
  set deleted_at = null,
      deleted_by = null,
      deletion_reason = null,
      deleted_status = null
  where id = target_expense_id
    and deleted_at is not null;

  get diagnostics affected_count = row_count;
  if affected_count = 1 then
    return;
  end if;

  update public.expenses
  set status = 'active',
      void_reason = null,
      voided_by = null,
      voided_at = null
  where id = target_expense_id
    and deleted_at is null
    and status = 'void';

  get diagnostics affected_count = row_count;
  if affected_count <> 1 then
    raise exception 'Expense is neither deleted nor voided';
  end if;
end;
$$;

revoke all on function public.log_finance_export(text, date, date, boolean)
  from public, anon, authenticated, service_role;
drop function public.log_finance_export(text, date, date, boolean);

create or replace function public.log_finance_export(
  export_kind text,
  export_from date,
  export_through date,
  include_voided boolean,
  include_deleted boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  audit_event_id uuid;
begin
  if actor_id is null
    or not public.has_finance_access('full') then
    raise exception
      'Full AAL2 finance access is required to export records';
  end if;

  if export_kind not in ('payments', 'expenses') then
    raise exception 'Unsupported finance export type';
  end if;

  if export_from is null
    or export_through is null
    or export_from > export_through
    or include_voided is null
    or include_deleted is null then
    raise exception
      'A valid export date range and include choices are required';
  end if;

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    old_data,
    new_data
  )
  values (
    actor_id,
    'finance.exported',
    'finance_export',
    null,
    jsonb_build_object(
      'record_type', export_kind,
      'from', export_from,
      'through', export_through,
      'include_voided', include_voided,
      'include_deleted', include_deleted
    )
  )
  returning id into audit_event_id;

  return audit_event_id;
end;
$$;

create or replace function public.log_finance_receipt_download(receipt_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  download_allowed boolean := false;
begin
  if actor_id is null
    or not public.is_login_staff() then
    raise exception 'A staff profile is required to request a receipt';
  end if;

  download_allowed :=
    public.has_finance_access('view')
    and exists (
      select 1
      from public.finance_receipts as receipt
      join public.expenses as expense
        on expense.id = receipt.expense_id
      where receipt.id = $1
        and receipt.upload_status = 'ready'
        and (
          expense.deleted_at is null
          or public.is_super_admin_aal2()
        )
    );

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    new_data
  )
  values (
    actor_id,
    case
      when download_allowed
      then 'finance.receipt.download_requested'
      else 'finance.receipt.download_denied'
    end,
    'finance_receipt',
    receipt_id,
    jsonb_build_object(
      'result',
      case
        when download_allowed
        then 'allowed'
        else 'denied'
      end
    )
  );

  return download_allowed;
end;
$$;

revoke all on function public.guard_finance_record_change()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_finance_record_change()
  from public, anon, authenticated, service_role;

revoke all on function public.soft_delete_finance_payment(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.soft_delete_finance_payment(uuid, text)
  to authenticated;

revoke all on function public.restore_finance_payment(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.restore_finance_payment(uuid)
  to authenticated;

revoke all on function public.soft_delete_finance_expense(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.soft_delete_finance_expense(uuid, text)
  to authenticated;

revoke all on function public.restore_finance_expense(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.restore_finance_expense(uuid)
  to authenticated;

revoke all on function public.log_finance_export(
  text,
  date,
  date,
  boolean,
  boolean
) from public, anon, authenticated, service_role;
grant execute on function public.log_finance_export(
  text,
  date,
  date,
  boolean,
  boolean
) to authenticated;

revoke all on function public.log_finance_receipt_download(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.log_finance_receipt_download(uuid)
  to authenticated;

commit;
```

### Read-only verification query

```sql
SELECT
  (
    SELECT count(*) FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid IN ('public.payments_received'::regclass, 'public.expenses'::regclass)
      AND attribute.attname IN ('deleted_at', 'deleted_by', 'deletion_reason', 'deleted_status')
      AND NOT attribute.attisdropped
  ) AS deletion_column_count,
  to_regprocedure('public.log_finance_export(text,date,date,boolean)') IS NULL AS old_export_signature_removed,
  to_regprocedure('public.log_finance_export(text,date,date,boolean,boolean)') IS NOT NULL AS new_export_signature_present,
  has_function_privilege('authenticated', 'public.log_finance_export(text,date,date,boolean,boolean)', 'EXECUTE') AS authenticated_can_export,
  NOT has_function_privilege('anon', 'public.log_finance_export(text,date,date,boolean,boolean)', 'EXECUTE') AS anon_denied,
  NOT has_function_privilege('service_role', 'public.log_finance_export(text,date,date,boolean,boolean)', 'EXECUTE') AS service_role_denied,
  NOT has_table_privilege('authenticated', 'public.payments_received', 'DELETE')
    AND NOT has_table_privilege('authenticated', 'public.expenses', 'DELETE')
    AND NOT has_table_privilege('authenticated', 'public.finance_receipts', 'DELETE') AS no_authenticated_delete_grants,
  (
    SELECT count(*) = 2 FROM pg_catalog.pg_constraint AS constraint_row
    WHERE constraint_row.conname IN ('payments_received_deletion_metadata_check', 'expenses_deletion_metadata_check')
  ) AS deletion_checks_present;
```

**Exact expected result:** Exactly one row: deletion_column_count=8; all seven remaining columns are true.

**If it fails:** Stop and keep the flag off. Save the full error and query result for your reviewer. Do not rerun an already-successful migration, drop existing objects, or attempt manual cleanup. A preflight failure may mean the schema already has part or all of the migration; have the reviewer compare migration history before choosing a safe next step. For a rollback test error, use a fresh SQL Editor query to check whether the transaction was rolled back; never delete business rows to clean up a test.

**Flag afterward:** Keep FINANCE_SOFT_DELETE_ENABLED=false until the rollback test and all verifications pass.

## 3. Finance rollback-only security test

**File:** `supabase/tests/finance_soft_delete_restore_security.sql`

**What and why:** Creates synthetic users and finance rows inside a transaction, checks AAL2 and role boundaries, accountant edit/void rights, deleted receipt access, no hard deletes/DELETE grants, audit omissions and restore behavior, then rolls everything back. Its result table contains 10 rows.

**Click-by-click:** Use the shared SQL Editor steps above. For this file, open `supabase/tests/finance_soft_delete_restore_security.sql`, paste only this entire file into a fresh query, and click Run once. Reviewer approval and the owner's decision are required before any SQL is run.

### Complete SQL (copied from the draft file)

```sql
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
```

### Read-only verification query

```sql
SELECT count(*) AS remaining_finance_test_profiles
FROM public.profiles
WHERE email LIKE 'finance-soft-%@example.invalid';
```

**Exact expected result:** The test itself must return exactly 10 result rows, each with passed=true. The read-only cleanup query must return 0.

**If it fails:** Stop and keep the flag off. Save the full error and query result for your reviewer. Do not rerun an already-successful migration, drop existing objects, or attempt manual cleanup. A preflight failure may mean the schema already has part or all of the migration; have the reviewer compare migration history before choosing a safe next step. For a rollback test error, use a fresh SQL Editor query to check whether the transaction was rolled back; never delete business rows to clean up a test.

**Flag afterward:** Keep FINANCE_SOFT_DELETE_ENABLED=false until a reviewer and the owner accept the test output.

## 4. Profile self-service and access

**File:** `supabase/migrations/20261208230000_profiles_self_service_and_access.sql`

**What and why:** Adds bio/photo visibility fields, enforces the 500-character bio limit, limits self-update to full_name, phone, bio and timezone, and creates narrowly granted profile/position/visibility functions. Position and contact visibility changes require AAL2.

**Click-by-click:** Use the shared SQL Editor steps above. For this file, open `supabase/migrations/20261208230000_profiles_self_service_and_access.sql`, paste only this entire file into a fresh query, and click Run once. Reviewer approval and the owner's decision are required before any SQL is run.

### Complete SQL (copied from the draft file)

```sql
begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.audit_logs') is null
    or to_regclass('public.client_users') is null
    or to_regclass('public.staff_assignments') is null
    or to_regclass('public.client_staff_details') is null
    or to_regprocedure('public.is_admin()') is null
    or to_regprocedure('public.is_assigned_to_client(uuid)') is null
    or to_regprocedure('public.user_client_ids()') is null then
    raise exception
      'Preflight failed: apply and verify the foundation and client-security migrations first.';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_attribute as attribute
    where attribute.attrelid = 'public.profiles'::regclass
      and attribute.attname in (
        'bio',
        'avatar_path',
        'client_email_visible',
        'client_phone_visible'
      )
      and not attribute.attisdropped
  ) then
    raise exception
      'Preflight failed: profile feature columns already exist; inspect the prior migration state.';
  end if;
end;
$preflight$;

alter table public.profiles
  add column bio text,
  add column avatar_path text,
  add column client_email_visible boolean not null default false,
  add column client_phone_visible boolean not null default false;

alter table public.profiles
  add constraint profiles_bio_max_length_check
  check (bio is null or char_length(bio) <= 500);

alter table public.profiles
  add constraint profiles_avatar_path_format_check
  check (
    avatar_path is null
    or avatar_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$'
  );

revoke update on table public.profiles from authenticated;
revoke update (
  id,
  email,
  full_name,
  phone,
  avatar_url,
  bio,
  avatar_path,
  role,
  status,
  job_title,
  timezone,
  client_email_visible,
  client_phone_visible,
  last_seen_at,
  created_at,
  updated_at
)
  on table public.profiles
  from authenticated;
grant update (full_name, phone, bio, timezone)
  on table public.profiles
  to authenticated;

create function public.read_my_profile()
returns table (
  profile_id uuid,
  email text,
  full_name text,
  "position" text,
  avatar_path text,
  bio text,
  phone text,
  timezone text,
  client_email_visible boolean,
  client_phone_visible boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    profile.id,
    profile.email,
    profile.full_name,
    profile.job_title,
    profile.avatar_path,
    profile.bio,
    profile.phone,
    profile.timezone,
    profile.client_email_visible,
    profile.client_phone_visible
  from public.profiles as profile
  where profile.id = (select auth.uid())
    and profile.status = 'active'::public.profile_status;
$$;

create function public.update_my_profile(
  new_full_name text,
  new_phone text,
  new_bio text,
  new_timezone text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  affected_count integer;
begin
  if actor_id is null then
    raise exception 'An authenticated profile is required';
  end if;

  if new_full_name is not null and length(trim(new_full_name)) > 120 then
    raise exception 'Full name must be 120 characters or fewer';
  end if;

  if new_phone is not null and length(trim(new_phone)) > 50 then
    raise exception 'Phone must be 50 characters or fewer';
  end if;

  if new_bio is not null and char_length(new_bio) > 500 then
    raise exception 'Bio must be 500 characters or fewer';
  end if;

  if new_timezone is null
    or not exists (
      select 1
      from pg_catalog.pg_timezone_names as timezone_name
      where timezone_name.name = new_timezone
    ) then
    raise exception 'Choose a valid time zone';
  end if;

  update public.profiles as profile
  set full_name = nullif(trim(new_full_name), ''),
      phone = nullif(trim(new_phone), ''),
      bio = nullif(trim(new_bio), ''),
      timezone = new_timezone,
      updated_at = now()
  where profile.id = actor_id
    and profile.status = 'active'::public.profile_status;

  get diagnostics affected_count = row_count;
  if affected_count <> 1 then
    raise exception 'An active profile is required to update profile details';
  end if;
end;
$$;

create function public.set_profile_position(
  target_profile_id uuid,
  new_position text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  previous_position text;
  affected_count integer;
begin
  if actor_id is null or not public.is_admin() then
    raise exception 'An AAL2 Administrator is required to set a position';
  end if;

  if ((select auth.jwt()) ->> 'aal') is distinct from 'aal2'
    or target_profile_id = actor_id then
    raise exception 'An AAL2 Administrator is required to set a position';
  end if;

  if new_position is not null and length(trim(new_position)) > 120 then
    raise exception 'Position must be 120 characters or fewer';
  end if;

  select profile.job_title
  into previous_position
  from public.profiles as profile
  where profile.id = target_profile_id
  for update;

  if not found then
    raise exception 'The selected profile does not exist';
  end if;

  update public.profiles as profile
  set job_title = nullif(trim(new_position), ''),
      updated_at = now()
  where profile.id = target_profile_id
    and profile.job_title is distinct from nullif(trim(new_position), '');

  get diagnostics affected_count = row_count;
  if affected_count = 1 then
    insert into public.audit_logs (
      actor_id,
      action,
      entity_type,
      entity_id,
      old_data,
      new_data
    )
    values (
      actor_id,
      'profile.position_changed',
      'profile',
      target_profile_id,
      jsonb_build_object('position', previous_position),
      jsonb_build_object('position', nullif(trim(new_position), ''))
    );
  end if;
end;
$$;

create function public.set_profile_client_contact_visibility(
  target_profile_id uuid,
  show_email boolean,
  show_phone boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  previous_email_visible boolean;
  previous_phone_visible boolean;
  target_role public.app_role;
  affected_count integer;
begin
  if actor_id is null or not public.is_admin() then
    raise exception 'An AAL2 Administrator is required to change client contact visibility';
  end if;

  if ((select auth.jwt()) ->> 'aal') is distinct from 'aal2' then
    raise exception
      'An AAL2 Administrator is required to change client contact visibility';
  end if;

  if show_email is null or show_phone is null then
    raise exception 'Choose whether email and phone may be shown to clients';
  end if;

  select
    profile.client_email_visible,
    profile.client_phone_visible,
    profile.role
  into previous_email_visible, previous_phone_visible, target_role
  from public.profiles as profile
  where profile.id = target_profile_id
  for update;

  if not found then
    raise exception 'The selected profile does not exist';
  end if;

  if target_role not in (
    'super_admin'::public.app_role,
    'admin'::public.app_role,
    'manager'::public.app_role,
    'employee'::public.app_role
  ) then
    raise exception 'Client contact visibility applies only to staff profiles';
  end if;

  update public.profiles as profile
  set client_email_visible = show_email,
      client_phone_visible = show_phone,
      updated_at = now()
  where profile.id = target_profile_id
    and (
      profile.client_email_visible is distinct from show_email
      or profile.client_phone_visible is distinct from show_phone
    );

  get diagnostics affected_count = row_count;
  if affected_count = 1 then
    insert into public.audit_logs (
      actor_id,
      action,
      entity_type,
      entity_id,
      old_data,
      new_data
    )
    values (
      actor_id,
      'profile.client_contact_visibility_changed',
      'profile',
      target_profile_id,
      jsonb_build_object(
        'email_visible_to_clients', previous_email_visible,
        'phone_visible_to_clients', previous_phone_visible
      ),
      jsonb_build_object(
        'email_visible_to_clients', show_email,
        'phone_visible_to_clients', show_phone
      )
    );
  end if;
end;
$$;

create function public.set_profile_avatar_path_by_server(
  target_profile_id uuid,
  actor_profile_id uuid,
  new_avatar_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_avatar_path text;
  actor_status public.profile_status;
begin
  if actor_profile_id is null
    or actor_profile_id <> target_profile_id then
    raise exception 'A user may change only their own profile photo';
  end if;

  if new_avatar_path is not null
    and new_avatar_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$' then
    raise exception 'Profile photo path must be an opaque WebP object name';
  end if;

  select profile.status
  into actor_status
  from public.profiles as profile
  where profile.id = actor_profile_id;

  if not found or actor_status <> 'active'::public.profile_status then
    raise exception 'An active profile is required to change its photo';
  end if;

  select profile.avatar_path
  into previous_avatar_path
  from public.profiles as profile
  where profile.id = target_profile_id
  for update;

  if not found then
    raise exception 'The selected profile does not exist';
  end if;

  if previous_avatar_path is distinct from new_avatar_path then
    update public.profiles as profile
    set avatar_path = new_avatar_path,
        updated_at = now()
    where profile.id = target_profile_id;

    insert into public.audit_logs (
      actor_id,
      action,
      entity_type,
      entity_id,
      old_data,
      new_data
    )
    values (
      actor_profile_id,
      'profile.photo_changed',
      'profile',
      target_profile_id,
      jsonb_build_object('avatar_path', previous_avatar_path),
      jsonb_build_object('avatar_path', new_avatar_path)
    );
  end if;
end;
$$;

create function public.list_assigned_client_user_profiles(target_client_id uuid)
returns table (
  client_id uuid,
  profile_id uuid,
  full_name text,
  email text,
  avatar_path text,
  "position" text,
  bio text,
  phone text,
  timezone text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    membership.client_id,
    profile.id,
    profile.full_name,
    profile.email,
    profile.avatar_path,
    profile.job_title,
    profile.bio,
    profile.phone,
    profile.timezone
  from public.client_users as membership
  join public.profiles as profile
    on profile.id = membership.user_id
  where membership.client_id = target_client_id
    and profile.role = 'client'::public.app_role
    and (
      (
        profile.status = 'active'::public.profile_status
        and (
          public.is_admin()
          or public.is_assigned_to_client(target_client_id)
        )
      )
      or (
        public.is_admin()
        and profile.status in (
          'invited'::public.profile_status,
          'suspended'::public.profile_status
        )
      )
    )
  order by profile.full_name nulls last, profile.email;
$$;

create or replace function public.ensure_staff_assignment_profile_roles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  employee_role public.app_role;
  employee_status public.profile_status;
  actor_role public.app_role;
  actor_status public.profile_status;
begin
  select profile.role, profile.status
  into employee_role, employee_status
  from public.profiles as profile
  where profile.id = new.employee_id;

  if not found
    or employee_role::text <> new.assignment_role then
    raise exception 'staff_assignments must match the employee profile role';
  end if;

  if tg_op = 'INSERT'
    or new.employee_id is distinct from old.employee_id
    or new.assignment_role is distinct from old.assignment_role then
    if employee_status not in (
      'active'::public.profile_status,
      'invited'::public.profile_status
    ) then
      raise exception 'staff_assignments require an active or invited staff profile';
    end if;
  end if;

  if tg_op = 'INSERT'
    or new.assigned_by is distinct from old.assigned_by then
    select profile.role, profile.status
    into actor_role, actor_status
    from public.profiles as profile
    where profile.id = new.assigned_by;

    if not found
      or actor_role not in (
        'super_admin'::public.app_role,
        'admin'::public.app_role
      )
      or actor_status <> 'active'::public.profile_status then
      raise exception 'assigned_by must reference an active administrator profile';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.read_my_profile()
  from public, anon, authenticated, service_role;
grant execute on function public.read_my_profile()
  to authenticated;

revoke all on function public.update_my_profile(text, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.update_my_profile(text, text, text, text)
  to authenticated;

revoke all on function public.set_profile_position(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.set_profile_position(uuid, text)
  to authenticated;

revoke all on function public.set_profile_client_contact_visibility(uuid, boolean, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.set_profile_client_contact_visibility(uuid, boolean, boolean)
  to authenticated;

revoke all on function public.set_profile_avatar_path_by_server(uuid, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.set_profile_avatar_path_by_server(uuid, uuid, text)
  to service_role;

revoke all on function public.list_assigned_client_user_profiles(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.list_assigned_client_user_profiles(uuid)
  to authenticated;

revoke all on function public.ensure_staff_assignment_profile_roles()
  from public, anon, authenticated, service_role;

commit;
```

### Read-only verification query

```sql
SELECT
  (
    SELECT count(*) = 4 FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.profiles'::regclass
      AND attribute.attname IN ('bio', 'avatar_path', 'client_email_visible', 'client_phone_visible')
      AND NOT attribute.attisdropped
  ) AS profile_columns_present,
  EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid = 'public.profiles'::regclass AND conname = 'profiles_bio_max_length_check') AS bio_limit_present,
  has_column_privilege('authenticated', 'public.profiles', 'full_name', 'UPDATE') AS can_update_full_name,
  has_column_privilege('authenticated', 'public.profiles', 'phone', 'UPDATE') AS can_update_phone,
  has_column_privilege('authenticated', 'public.profiles', 'bio', 'UPDATE') AS can_update_bio,
  has_column_privilege('authenticated', 'public.profiles', 'timezone', 'UPDATE') AS can_update_timezone,
  NOT has_column_privilege('authenticated', 'public.profiles', 'job_title', 'UPDATE') AS cannot_update_position,
  NOT has_column_privilege('authenticated', 'public.profiles', 'avatar_url', 'UPDATE') AS cannot_update_avatar_url,
  NOT has_column_privilege('authenticated', 'public.profiles', 'avatar_path', 'UPDATE') AS cannot_update_avatar_path,
  NOT has_column_privilege('authenticated', 'public.profiles', 'role', 'UPDATE') AS cannot_update_role;
```

**Exact expected result:** Exactly one row; all ten columns are true.

**If it fails:** Stop and keep the flag off. Save the full error and query result for your reviewer. Do not rerun an already-successful migration, drop existing objects, or attempt manual cleanup. A preflight failure may mean the schema already has part or all of the migration; have the reviewer compare migration history before choosing a safe next step. For a rollback test error, use a fresh SQL Editor query to check whether the transaction was rolled back; never delete business rows to clean up a test.

**Flag afterward:** Keep PROFILES_ENABLED=false until all four profile migrations and the rollback test pass.

## 5. Private profile-photo bucket and client team view

**File:** `supabase/migrations/20261208230100_profile_photos_and_client_team.sql`

**What and why:** Creates the private 2 MB JPEG/PNG/WebP photo bucket with a restrictive no-browser-access policy. The client staff-list function returns only name, photo path and position.

**Click-by-click:** Use the shared SQL Editor steps above. For this file, open `supabase/migrations/20261208230100_profile_photos_and_client_team.sql`, paste only this entire file into a fresh query, and click Run once. Reviewer approval and the owner's decision are required before any SQL is run.

### Complete SQL (copied from the draft file)

```sql
begin;

do $preflight$
begin
  if to_regclass('storage.objects') is null
    or not exists (
      select 1
      from pg_catalog.pg_class as relation
      where relation.oid = 'storage.objects'::regclass
        and relation.relrowsecurity
    ) then
    raise exception
      'Profile photo migration stopped: Supabase Storage objects must exist with row-level security enabled.';
  end if;

  if to_regclass('public.profiles') is null
    or to_regclass('public.audit_logs') is null
    or not exists (
      select 1
      from pg_catalog.pg_attribute as attribute
      where attribute.attrelid = 'public.profiles'::regclass
        and attribute.attname = 'avatar_path'
        and not attribute.attisdropped
    )
    or to_regprocedure('public.can_view_profile_avatar(uuid)') is not null then
    raise exception
      'Profile photo migration stopped: apply the profile self-service draft first and confirm the avatar policy function is not already present.';
  end if;
end;
$preflight$;

do $bucket_preflight$
begin
  if exists (
    select 1
    from storage.buckets
    where id = 'quozira-profile-photos'
  ) then
    raise exception
      'Profile photo bucket already exists; inspect its privacy and size settings before continuing.';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_policy as policy
    where policy.polrelid = 'storage.objects'::regclass
      and policy.polname = 'profile_photos_no_browser_access'
  ) then
    raise exception
      'Profile photo policy already exists; inspect its privacy configuration before continuing.';
  end if;
end;
$bucket_preflight$;

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'quozira-profile-photos',
  'Quozira Profile Photos',
  false,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']::text[]
);

create policy profile_photos_no_browser_access
  on storage.objects
  as restrictive
  for all
  to anon, authenticated
  using (bucket_id <> 'quozira-profile-photos')
  with check (bucket_id <> 'quozira-profile-photos');

create function public.list_client_assigned_staff()
returns table (
  client_id uuid,
  profile_id uuid,
  full_name text,
  avatar_path text,
  "position" text
)
language sql
stable
security definer
set search_path = ''
as $$
  with my_clients as (
    select user_client_ids.client_id
    from public.user_client_ids() as user_client_ids(client_id)
  ),
  assigned_profiles as (
    select assignment.client_id, assignment.employee_id as profile_id
    from public.staff_assignments as assignment
    join my_clients
      on my_clients.client_id = assignment.client_id
    where assignment.revoked_at is null

    union

    select staff_details.client_id, staff_details.account_manager_id
    from public.client_staff_details as staff_details
    join my_clients
      on my_clients.client_id = staff_details.client_id
    where staff_details.account_manager_id is not null
  )
  select
    assigned.client_id,
    profile.id,
    profile.full_name,
    profile.avatar_path,
    profile.job_title
  from assigned_profiles as assigned
  join public.profiles as profile
    on profile.id = assigned.profile_id
  where public.current_user_role() = 'client'::public.app_role
    and profile.status = 'active'::public.profile_status
    and profile.role in (
      'super_admin'::public.app_role,
      'admin'::public.app_role,
      'manager'::public.app_role,
      'employee'::public.app_role
    )
  order by assigned.client_id, profile.full_name nulls last, profile.id;
$$;

create function public.can_view_profile_avatar(target_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select auth.uid()) is not null
    and exists (
      select 1
      from public.profiles as target_profile
      where target_profile.id = target_profile_id
        and target_profile.status = 'active'::public.profile_status
        and (
          target_profile.id = (select auth.uid())
          or public.is_admin()
          or exists (
            select 1
            from public.client_users as membership
            where membership.user_id = target_profile.id
              and (
                public.is_admin()
                or public.is_assigned_to_client(membership.client_id)
              )
          )
          or exists (
            select 1
            from public.list_client_assigned_staff() as assigned_staff
            where assigned_staff.profile_id = target_profile.id
          )
        )
    ),
    false
  );
$$;

revoke all on function public.list_client_assigned_staff()
  from public, anon, authenticated, service_role;
grant execute on function public.list_client_assigned_staff()
  to authenticated;

revoke all on function public.can_view_profile_avatar(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.can_view_profile_avatar(uuid)
  to authenticated;

commit;
```

### Read-only verification query

```sql
SELECT
  EXISTS (SELECT 1 FROM storage.buckets AS bucket WHERE bucket.id = 'quozira-profile-photos' AND NOT bucket.public AND bucket.file_size_limit = 2097152 AND bucket.allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]) AS private_bucket_and_limits_present,
  EXISTS (SELECT 1 FROM pg_catalog.pg_policy AS policy WHERE policy.polrelid = 'storage.objects'::regclass AND policy.polname = 'profile_photos_no_browser_access' AND NOT policy.polpermissive) AS restrictive_storage_policy_present,
  pg_catalog.pg_get_function_result('public.list_client_assigned_staff()'::regprocedure) !~* '(email|phone)' AS client_staff_list_omits_contact_fields;
```

**Exact expected result:** Exactly one row: private_bucket_and_limits_present=true, restrictive_storage_policy_present=true, client_staff_list_omits_contact_fields=true.

**If it fails:** Stop and keep the flag off. Save the full error and query result for your reviewer. Do not rerun an already-successful migration, drop existing objects, or attempt manual cleanup. A preflight failure may mean the schema already has part or all of the migration; have the reviewer compare migration history before choosing a safe next step. For a rollback test error, use a fresh SQL Editor query to check whether the transaction was rolled back; never delete business rows to clean up a test.

**Flag afterward:** Keep PROFILES_ENABLED=false until hardening/cleanup migrations and the test also pass.

## 6. Profile display and access hardening

**File:** `supabase/migrations/20261209090000_profiles_display_and_access_hardening.sql`

**What and why:** Reasserts the editable-column boundary, requires AAL2 for administrator position changes, restricts the client-facing staff list to display fields, and separates optional email/phone visibility into a narrow function. It initializes the sole Super Administrator position to CEO & Founder when unset.

**Click-by-click:** Use the shared SQL Editor steps above. For this file, open `supabase/migrations/20261209090000_profiles_display_and_access_hardening.sql`, paste only this entire file into a fresh query, and click Run once. Reviewer approval and the owner's decision are required before any SQL is run.

### Complete SQL (copied from the draft file)

```sql
begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.audit_logs') is null
    or to_regprocedure('public.set_profile_position(uuid,text)') is null
    or to_regprocedure('public.list_client_assigned_staff()') is null
    or to_regprocedure('public.can_view_profile_avatar(uuid)') is null then
    raise exception
      'Preflight failed: apply and verify both initial profile migrations first.';
  end if;

  if (
    select count(*)
    from pg_catalog.pg_attribute as attribute
    where attribute.attrelid = 'public.profiles'::regclass
      and attribute.attname in (
        'bio',
        'avatar_path',
        'client_email_visible',
        'client_phone_visible'
      )
      and not attribute.attisdropped
  ) <> 4 then
    raise exception
      'Preflight failed: required profile feature columns are missing.';
  end if;
end;
$preflight$;

revoke update on table public.profiles from authenticated;
revoke update (
  id,
  email,
  full_name,
  phone,
  avatar_url,
  bio,
  avatar_path,
  role,
  status,
  job_title,
  timezone,
  client_email_visible,
  client_phone_visible,
  last_seen_at,
  created_at,
  updated_at
)
  on table public.profiles
  from authenticated;
grant update (full_name, phone, bio, timezone)
  on table public.profiles
  to authenticated;

create or replace function public.set_profile_position(
  target_profile_id uuid,
  new_position text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  previous_position text;
  normalized_position text := nullif(trim(new_position), '');
  affected_count integer;
begin
  if actor_id is null
    or not public.is_admin()
    or ((select auth.jwt()) ->> 'aal') is distinct from 'aal2'
    or target_profile_id = actor_id then
    raise exception 'An AAL2 Administrator is required to set a position';
  end if;

  if new_position is not null and length(trim(new_position)) > 120 then
    raise exception 'Position must be 120 characters or fewer';
  end if;

  select profile.job_title
  into previous_position
  from public.profiles as profile
  where profile.id = target_profile_id
  for update;

  if not found then
    raise exception 'The selected profile does not exist';
  end if;

  update public.profiles as profile
  set job_title = normalized_position,
      updated_at = now()
  where profile.id = target_profile_id
    and profile.job_title is distinct from normalized_position;

  get diagnostics affected_count = row_count;
  if affected_count = 1 then
    insert into public.audit_logs (
      actor_id,
      action,
      entity_type,
      entity_id,
      old_data,
      new_data
    )
    values (
      actor_id,
      'profile.position_changed',
      'profile',
      target_profile_id,
      jsonb_build_object('position', previous_position),
      jsonb_build_object('position', normalized_position)
    );
  end if;
end;
$$;

revoke all on function public.set_profile_position(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.set_profile_position(uuid, text)
  to authenticated;

revoke all on function public.can_view_profile_avatar(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.list_client_assigned_staff()
  from public, anon, authenticated, service_role;
drop function public.can_view_profile_avatar(uuid);
drop function public.list_client_assigned_staff();

create function public.list_client_assigned_staff()
returns table (
  client_id uuid,
  profile_id uuid,
  full_name text,
  avatar_path text,
  "position" text
)
language sql
stable
security definer
set search_path = ''
as $$
  with my_clients as (
    select user_client_ids.client_id
    from public.user_client_ids() as user_client_ids(client_id)
  ),
  assigned_profiles as (
    select assignment.client_id, assignment.employee_id as profile_id
    from public.staff_assignments as assignment
    join my_clients
      on my_clients.client_id = assignment.client_id
    where assignment.revoked_at is null

    union

    select staff_details.client_id, staff_details.account_manager_id
    from public.client_staff_details as staff_details
    join my_clients
      on my_clients.client_id = staff_details.client_id
    where staff_details.account_manager_id is not null
  )
  select
    assigned.client_id,
    profile.id,
    profile.full_name,
    profile.avatar_path,
    profile.job_title
  from assigned_profiles as assigned
  join public.profiles as profile
    on profile.id = assigned.profile_id
  where public.current_user_role() = 'client'::public.app_role
    and profile.status = 'active'::public.profile_status
    and profile.role in (
      'super_admin'::public.app_role,
      'admin'::public.app_role,
      'manager'::public.app_role,
      'employee'::public.app_role
    )
  order by assigned.client_id, profile.full_name nulls last, profile.id;
$$;

create function public.list_client_assigned_staff_contact()
returns table (
  client_id uuid,
  profile_id uuid,
  email text,
  phone text
)
language sql
stable
security definer
set search_path = ''
as $$
  with my_clients as (
    select user_client_ids.client_id
    from public.user_client_ids() as user_client_ids(client_id)
  ),
  assigned_profiles as (
    select assignment.client_id, assignment.employee_id as profile_id
    from public.staff_assignments as assignment
    join my_clients
      on my_clients.client_id = assignment.client_id
    where assignment.revoked_at is null

    union

    select staff_details.client_id, staff_details.account_manager_id
    from public.client_staff_details as staff_details
    join my_clients
      on my_clients.client_id = staff_details.client_id
    where staff_details.account_manager_id is not null
  )
  select
    assigned.client_id,
    profile.id,
    case when profile.client_email_visible then profile.email end,
    case when profile.client_phone_visible then profile.phone end
  from assigned_profiles as assigned
  join public.profiles as profile
    on profile.id = assigned.profile_id
  where public.current_user_role() = 'client'::public.app_role
    and profile.status = 'active'::public.profile_status
    and profile.role in (
      'super_admin'::public.app_role,
      'admin'::public.app_role,
      'manager'::public.app_role,
      'employee'::public.app_role
    )
    and (profile.client_email_visible or profile.client_phone_visible)
  order by assigned.client_id, profile.full_name nulls last, profile.id;
$$;

revoke all on function public.list_client_assigned_staff()
  from public, anon, authenticated, service_role;
grant execute on function public.list_client_assigned_staff()
  to authenticated;

revoke all on function public.list_client_assigned_staff_contact()
  from public, anon, authenticated, service_role;
grant execute on function public.list_client_assigned_staff_contact()
  to authenticated;

create function public.can_view_profile_avatar(target_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select auth.uid()) is not null
    and exists (
      select 1
      from public.profiles as target_profile
      where target_profile.id = target_profile_id
        and target_profile.status = 'active'::public.profile_status
        and (
          target_profile.id = (select auth.uid())
          or public.is_admin()
          or exists (
            select 1
            from public.client_users as membership
            where membership.user_id = target_profile.id
              and (
                public.is_admin()
                or public.is_assigned_to_client(membership.client_id)
              )
          )
          or exists (
            select 1
            from public.list_client_assigned_staff() as assigned_staff
            where assigned_staff.profile_id = target_profile.id
          )
        )
    ),
    false
  );
$$;

revoke all on function public.can_view_profile_avatar(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.can_view_profile_avatar(uuid)
  to authenticated;

do $owner_position$
declare
  owner_profile_id uuid;
begin
  select profile.id
  into owner_profile_id
  from public.profiles as profile
  where profile.role = 'super_admin'::public.app_role
    and profile.job_title is null
    and (
      select count(*)
      from public.profiles as other_profile
      where other_profile.role = 'super_admin'::public.app_role
    ) = 1
  for update;

  if found then
    update public.profiles as profile
    set job_title = 'CEO & Founder',
        updated_at = now()
    where profile.id = owner_profile_id;

    insert into public.audit_logs (
      actor_id, action, entity_type, entity_id, old_data, new_data
    )
    values (
      null,
      'profile.position_initialized',
      'profile',
      owner_profile_id,
      jsonb_build_object('position', null),
      jsonb_build_object('position', 'CEO & Founder')
    );
  end if;
end;
$owner_position$;

commit;
```

### Read-only verification query

```sql
SELECT
  has_function_privilege('authenticated', 'public.read_my_profile()', 'EXECUTE') AS authenticated_can_read_own_profile,
  NOT has_function_privilege('anon', 'public.read_my_profile()', 'EXECUTE') AS anon_cannot_read_profile_rpc,
  NOT has_function_privilege('service_role', 'public.read_my_profile()', 'EXECUTE') AS service_role_cannot_call_profile_rpc,
  pg_catalog.pg_get_function_result('public.list_client_assigned_staff()'::regprocedure) !~* '(email|phone)' AS assigned_staff_list_omits_contact,
  pg_catalog.pg_get_function_result('public.list_client_assigned_staff_contact()'::regprocedure) ~* '(email|phone)' AS contact_opt_in_is_separate;
```

**Exact expected result:** Exactly one row; all five columns are true.

**If it fails:** Stop and keep the flag off. Save the full error and query result for your reviewer. Do not rerun an already-successful migration, drop existing objects, or attempt manual cleanup. A preflight failure may mean the schema already has part or all of the migration; have the reviewer compare migration history before choosing a safe next step. For a rollback test error, use a fresh SQL Editor query to check whether the transaction was rolled back; never delete business rows to clean up a test.

**Flag afterward:** Keep PROFILES_ENABLED=false until cleanup tracking and the rollback test pass.

## 7. Profile-photo cleanup tracking

**File:** `supabase/migrations/20261209090100_profile_photo_cleanup_tracking.sql`

**What and why:** Adds a private cleanup queue and changes the server-only avatar-path function to audit the change and retain the replaced opaque path for cleanup. The app attempts immediate removal and offers Super Administrator retries.

**Click-by-click:** Use the shared SQL Editor steps above. For this file, open `supabase/migrations/20261209090100_profile_photo_cleanup_tracking.sql`, paste only this entire file into a fresh query, and click Run once. Reviewer approval and the owner's decision are required before any SQL is run.

### Complete SQL (copied from the draft file)

```sql
begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.audit_logs') is null
    or to_regclass('storage.buckets') is null
    or to_regprocedure('public.set_profile_avatar_path_by_server(uuid,uuid,text)') is null then
    raise exception
      'Preflight failed: apply and verify profile access and photo migrations first.';
  end if;

  if to_regclass('public.profile_photo_cleanup') is not null then
    raise exception
      'Preflight failed: profile_photo_cleanup already exists; inspect the prior migration state.';
  end if;

  if not exists (
    select 1
    from storage.buckets as bucket
    where bucket.id = 'quozira-profile-photos'
      and not bucket.public
      and bucket.file_size_limit = 2097152
      and bucket.allowed_mime_types =
        array['image/jpeg', 'image/png', 'image/webp']::text[]
  ) then
    raise exception
      'Preflight failed: the profile photo bucket is missing or has unexpected privacy or file limits.';
  end if;
end;
$preflight$;

create table public.profile_photo_cleanup (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null
    references public.profiles (id) on delete restrict,
  storage_path text not null unique
    check (
      storage_path ~
        '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$'
    ),
  queued_at timestamptz not null default now(),
  cleaned_at timestamptz,
  last_error text
);

create index profile_photo_cleanup_pending_idx
  on public.profile_photo_cleanup (queued_at, id)
  where cleaned_at is null;

alter table public.profile_photo_cleanup enable row level security;
revoke all on table public.profile_photo_cleanup
  from public, anon, authenticated, service_role;
grant select, insert, update on table public.profile_photo_cleanup
  to service_role;

drop function public.set_profile_avatar_path_by_server(uuid, uuid, text);

create function public.set_profile_avatar_path_by_server(
  target_profile_id uuid,
  actor_profile_id uuid,
  new_avatar_path text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_avatar_path text;
  actor_status public.profile_status;
begin
  if actor_profile_id is null
    or actor_profile_id <> target_profile_id then
    raise exception 'A user may change only their own profile photo';
  end if;

  if new_avatar_path is not null
    and new_avatar_path !~
      '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$' then
    raise exception 'Profile photo path must be an opaque WebP object name';
  end if;

  select profile.status
  into actor_status
  from public.profiles as profile
  where profile.id = actor_profile_id;

  if not found or actor_status <> 'active'::public.profile_status then
    raise exception 'An active profile is required to change its photo';
  end if;

  if new_avatar_path is not null and exists (
    select 1
    from public.profiles as profile
    where profile.avatar_path = new_avatar_path
      and profile.id <> target_profile_id
  ) then
    raise exception 'The selected profile photo path is already in use';
  end if;

  select profile.avatar_path
  into previous_avatar_path
  from public.profiles as profile
  where profile.id = target_profile_id
  for update;

  if not found then
    raise exception 'The selected profile does not exist';
  end if;

  if previous_avatar_path is distinct from new_avatar_path then
    update public.profiles as profile
    set avatar_path = new_avatar_path,
        updated_at = now()
    where profile.id = target_profile_id;

    insert into public.audit_logs (
      actor_id,
      action,
      entity_type,
      entity_id,
      old_data,
      new_data
    )
    values (
      actor_profile_id,
      'profile.photo_changed',
      'profile',
      target_profile_id,
      jsonb_build_object('avatar_path', previous_avatar_path),
      jsonb_build_object('avatar_path', new_avatar_path)
    );

    if previous_avatar_path is not null then
      insert into public.profile_photo_cleanup (
        profile_id,
        storage_path
      )
      values (
        target_profile_id,
        previous_avatar_path
      );
    end if;
  end if;

  return previous_avatar_path;
end;
$$;

revoke all on function public.set_profile_avatar_path_by_server(uuid, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.set_profile_avatar_path_by_server(uuid, uuid, text)
  to service_role;

commit;
```

### Read-only verification query

```sql
SELECT
  EXISTS (SELECT 1 FROM pg_catalog.pg_class AS relation WHERE relation.oid = 'public.profile_photo_cleanup'::regclass AND relation.relrowsecurity) AS cleanup_rls_enabled,
  has_table_privilege('service_role', 'public.profile_photo_cleanup', 'SELECT') AS service_role_can_process_queue,
  NOT has_table_privilege('authenticated', 'public.profile_photo_cleanup', 'SELECT') AS authenticated_cannot_read_queue,
  has_function_privilege('service_role', 'public.set_profile_avatar_path_by_server(uuid,uuid,text)', 'EXECUTE') AS service_role_can_set_photo_path,
  NOT has_function_privilege('authenticated', 'public.set_profile_avatar_path_by_server(uuid,uuid,text)', 'EXECUTE') AS authenticated_cannot_set_photo_path;
```

**Exact expected result:** Exactly one row; all five columns are true.

**If it fails:** Stop and keep the flag off. Save the full error and query result for your reviewer. Do not rerun an already-successful migration, drop existing objects, or attempt manual cleanup. A preflight failure may mean the schema already has part or all of the migration; have the reviewer compare migration history before choosing a safe next step. For a rollback test error, use a fresh SQL Editor query to check whether the transaction was rolled back; never delete business rows to clean up a test.

**Flag afterward:** Keep PROFILES_ENABLED=false until the rollback test passes.

## 8. Profile, position and photo rollback-only test

**File:** `supabase/tests/profile_photo_position_security.sql`

**What and why:** Checks editable/self-protected fields, bio length, AAL2 position and contact visibility, company-scoped client/staff visibility, photo-path grants, photo-change audit and cleanup tracking. It uses synthetic users and rolls back. Its result table contains 9 rows.

**Test status:** The owner reports that the corrected rerun returned all 9 result rows with `passed=true` and the standalone read-only cleanup query returned 0. The assigned-staff assertion expects `Synthetic Updated Name`, which the test sets earlier. This profile test checkpoint is complete. At the owner's request, `PROFILES_ENABLED=true` is set in the ignored local `.env.local`; this does not change any deployment environment or constitute deployment approval.

**Click-by-click:** Use the shared SQL Editor steps above. For this file, open `supabase/tests/profile_photo_position_security.sql`, paste only this entire file into a fresh query, and click Run once. Reviewer approval and the owner's decision are required before any SQL is run.

### Complete SQL (copied from the draft file)

```sql
-- Rollback-only security test for profile fields, positions and photo visibility.
-- Use synthetic rows only and run after reviewing and approving the migrations.
begin;
set transaction isolation level repeatable read;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.clients') is null
    or to_regclass('public.client_users') is null
    or to_regclass('public.staff_assignments') is null
    or to_regclass('public.client_staff_details') is null
    or to_regclass('public.profile_photo_cleanup') is null
    or to_regprocedure('public.read_my_profile()') is null
    or to_regprocedure('public.update_my_profile(text,text,text,text)') is null
    or to_regprocedure('public.set_profile_position(uuid,text)') is null
    or to_regprocedure('public.set_profile_client_contact_visibility(uuid,boolean,boolean)') is null
    or to_regprocedure('public.set_profile_avatar_path_by_server(uuid,uuid,text)') is null
    or to_regprocedure('public.list_assigned_client_user_profiles(uuid)') is null
    or to_regprocedure('public.list_client_assigned_staff()') is null
    or to_regprocedure('public.list_client_assigned_staff_contact()') is null
    or to_regprocedure('public.can_view_profile_avatar(uuid)') is null then
    raise exception
      'Draft test stopped: apply and verify all profile migrations first.';
  end if;
end;
$preflight$;

create temporary table profile_fixture_ids (
  super_admin_id uuid,
  admin_id uuid,
  manager_id uuid,
  assigned_employee_id uuid,
  company_b_employee_id uuid,
  client_a_id uuid,
  client_b_id uuid,
  company_a_id uuid,
  company_b_id uuid
) on commit drop;

insert into pg_temp.profile_fixture_ids
values (
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid()
);

create temporary table profile_test_results (
  test_name text primary key,
  passed boolean not null
) on commit drop;

grant select on pg_temp.profile_fixture_ids to authenticated;
grant select, insert on pg_temp.profile_test_results to authenticated;

create function pg_temp.profile_set_actor(test_user_id uuid, aal text)
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', test_user_id::text, true);
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', test_user_id,
      'role', 'authenticated',
      'aal', aal
    )::text,
    true
  );
end;
$$;

insert into auth.users (
  id, aud, role, email, email_confirmed_at
)
select fixture.user_id,
       'authenticated',
       'authenticated',
       'profile-security-' || fixture.role_name || '-'
         || fixture.user_id::text || '@example.invalid',
       now()
from pg_temp.profile_fixture_ids as ids
cross join lateral (
  values
    (ids.super_admin_id, 'super-admin'),
    (ids.admin_id, 'admin'),
    (ids.manager_id, 'manager'),
    (ids.assigned_employee_id, 'assigned-employee'),
    (ids.company_b_employee_id, 'company-b-employee'),
    (ids.client_a_id, 'client-a'),
    (ids.client_b_id, 'client-b')
) as fixture(user_id, role_name);

insert into public.profiles (
  id, email, full_name, role, status, job_title, avatar_path
)
select fixture.user_id,
       'profile-security-' || fixture.role_name || '-'
         || fixture.user_id::text || '@example.invalid',
       fixture.role_name,
       fixture.app_role,
       'active'::public.profile_status,
       fixture.position,
       fixture.avatar_path
from pg_temp.profile_fixture_ids as ids
cross join lateral (
  values
    (ids.super_admin_id, 'super-admin', 'super_admin'::public.app_role,
      'CEO & Founder', null::text),
    (ids.admin_id, 'admin', 'admin'::public.app_role,
      'Administrator', null::text),
    (ids.manager_id, 'manager', 'manager'::public.app_role,
      'Account Manager', null::text),
    (ids.assigned_employee_id, 'assigned-employee', 'employee'::public.app_role,
      'Client Service Agent',
      '10000000-0000-4000-8000-000000000001.webp'),
    (ids.company_b_employee_id, 'company-b-employee', 'employee'::public.app_role,
      'Company B Employee', null::text),
    (ids.client_a_id, 'client-a', 'client'::public.app_role,
      null::text, null::text),
    (ids.client_b_id, 'client-b', 'client'::public.app_role,
      null::text, null::text)
) as fixture(user_id, role_name, app_role, position, avatar_path);

do $fixtures$
declare
  fixture record;
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  insert into public.clients (id, company_name)
  values
    (fixture.company_a_id, '[PROFILE SECURITY TEST] Company A'),
    (fixture.company_b_id, '[PROFILE SECURITY TEST] Company B');

  insert into public.client_users (client_id, user_id)
  values
    (fixture.company_a_id, fixture.client_a_id),
    (fixture.company_b_id, fixture.client_b_id);

  insert into public.staff_assignments (
    employee_id,
    client_id,
    assignment_role,
    assigned_by
  )
  values
    (fixture.manager_id, fixture.company_a_id, 'manager', fixture.super_admin_id),
    (fixture.assigned_employee_id, fixture.company_a_id, 'employee',
      fixture.super_admin_id),
    (fixture.company_b_employee_id, fixture.company_b_id, 'employee',
      fixture.super_admin_id);
end;
$fixtures$;

set local role authenticated;
select pg_temp.profile_set_actor(
  (select assigned_employee_id from pg_temp.profile_fixture_ids),
  'aal1'
);

do $self_profile_boundaries$
declare
  fixture record;
  before_row record;
  after_row record;
  denied_position boolean := false;
  denied_avatar_path boolean := false;
  denied_avatar_url boolean := false;
  denied_role boolean := false;
  denied_long_bio boolean := false;
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  select profile.role, profile.job_title, profile.avatar_path,
         profile.avatar_url
  into before_row
  from public.profiles as profile
  where profile.id = fixture.assigned_employee_id;

  perform public.update_my_profile(
    'Synthetic Updated Name',
    '12345',
    'Synthetic profile biography',
    'UTC'
  );

  begin
    perform public.update_my_profile(
      'Synthetic Updated Name',
      '12345',
      repeat('x', 501),
      'UTC'
    );
  exception when others then
    denied_long_bio := true;
  end;

  begin
    update public.profiles
    set job_title = 'Self-assigned position'
    where id = fixture.assigned_employee_id;
  exception when insufficient_privilege then
    denied_position := true;
  end;

  begin
    update public.profiles
    set avatar_path = '20000000-0000-4000-8000-000000000002.webp'
    where id = fixture.assigned_employee_id;
  exception when insufficient_privilege then
    denied_avatar_path := true;
  end;

  begin
    update public.profiles
    set avatar_url = 'https://example.invalid/avatar.png'
    where id = fixture.assigned_employee_id;
  exception when insufficient_privilege then
    denied_avatar_url := true;
  end;

  begin
    update public.profiles
    set role = 'admin'::public.app_role
    where id = fixture.assigned_employee_id;
  exception when insufficient_privilege then
    denied_role := true;
  end;

  select profile.role, profile.job_title, profile.avatar_path,
         profile.avatar_url, profile.full_name, profile.phone,
         profile.bio, profile.timezone
  into after_row
  from public.profiles as profile
  where profile.id = fixture.assigned_employee_id;

  if not denied_position
    or not denied_avatar_path
    or not denied_avatar_url
    or not denied_role
    or not denied_long_bio then
    raise exception
      'FAIL: A user could directly update a protected profile field.';
  end if;

  if after_row.role is distinct from before_row.role
    or after_row.job_title is distinct from before_row.job_title
    or after_row.avatar_path is distinct from before_row.avatar_path
    or after_row.avatar_url is distinct from before_row.avatar_url
    or after_row.full_name is distinct from 'Synthetic Updated Name'
    or after_row.phone is distinct from '12345'
    or after_row.bio is distinct from 'Synthetic profile biography'
    or after_row.timezone is distinct from 'UTC' then
    raise exception 'FAIL: Self-service changed protected fields or missed editable fields.';
  end if;

  insert into pg_temp.profile_test_results
  values ('Own profile edits are limited to editable fields', true);
end;
$self_profile_boundaries$;

select pg_temp.profile_set_actor(
  (select admin_id from pg_temp.profile_fixture_ids),
  'aal1'
);

do $aal1_position_denial$
declare
  fixture record;
  denied boolean := false;
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  begin
    perform public.set_profile_position(
      fixture.assigned_employee_id,
      'Unauthorized position'
    );
  exception when others then
    denied := true;
  end;

  if not denied then
    raise exception 'FAIL: An AAL1 admin set a profile position.';
  end if;

  insert into pg_temp.profile_test_results
  values ('AAL1 administrator cannot set a position', true);
end;
$aal1_position_denial$;

select pg_temp.profile_set_actor(
  (select admin_id from pg_temp.profile_fixture_ids),
  'aal2'
);

do $admin_position_and_contact_setting$
declare
  fixture record;
  self_position_denied boolean := false;
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  begin
    perform public.set_profile_position(
      fixture.admin_id,
      'Self-assigned administrator title'
    );
  exception when others then
    self_position_denied := true;
  end;
  if not self_position_denied then
    raise exception 'FAIL: An administrator changed their own position.';
  end if;

  perform public.set_profile_position(
    fixture.assigned_employee_id,
    'Client Success Specialist'
  );

  if not exists (
    select 1
    from public.profiles as profile
    where profile.id = fixture.assigned_employee_id
      and profile.job_title = 'Client Success Specialist'
    and not profile.client_email_visible
      and not profile.client_phone_visible
  ) then
  raise exception 'FAIL: AAL2 administrator could not set the position.';
  end if;

  insert into pg_temp.profile_test_results
  values ('AAL2 administrator can set position and visibility', true);
end;
$admin_position_and_contact_setting$;

select pg_temp.profile_set_actor(
  (select client_a_id from pg_temp.profile_fixture_ids),
  'aal1'
);

do $client_visibility$
declare
  fixture record;
  visible_count integer;
  visible_name text;
  visible_position text;
  visible_avatar text;
  visible_email text;
  visible_phone text;
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  select count(*)
  into visible_count
  from public.profiles as profile
  where profile.id = fixture.client_b_id;

  if visible_count <> 0 then
    raise exception 'FAIL: A client can read another company client profile.';
  end if;

  select count(*)
  into visible_count
  from public.list_client_assigned_staff();

  if visible_count <> 2 then
    raise exception 'FAIL: Client A did not see exactly its assigned staff.';
  end if;

  if pg_catalog.pg_get_function_result(
    'public.list_client_assigned_staff()'::regprocedure
  ) ~* '(email|phone)' then
    raise exception 'FAIL: The client staff-list function exposes contact fields.';
  end if;

  select staff.full_name, staff."position", staff.avatar_path
  into visible_name, visible_position, visible_avatar
  from public.list_client_assigned_staff() as staff
  where staff.profile_id = fixture.assigned_employee_id;

  if visible_name <> 'Synthetic Updated Name'
    or visible_position <> 'Client Success Specialist'
    or visible_avatar <> '10000000-0000-4000-8000-000000000001.webp' then
    raise exception 'FAIL: Assigned staff display fields were incomplete.';
  end if;

  select contact.email, contact.phone
  into visible_email, visible_phone
  from public.list_client_assigned_staff_contact() as contact
  where contact.profile_id = fixture.assigned_employee_id;

  if visible_email is not null or visible_phone is not null then
    raise exception 'FAIL: Client contact fields were visible without permission.';
  end if;

  if not public.can_view_profile_avatar(fixture.assigned_employee_id) then
    raise exception 'FAIL: Client could not view assigned staff photo.';
  end if;

  insert into pg_temp.profile_test_results
  values ('Client sees assigned staff display fields only by default', true);
end;
$client_visibility$;

select pg_temp.profile_set_actor(
  (select admin_id from pg_temp.profile_fixture_ids),
  'aal2'
);

do $admin_enables_email_visibility$
declare
  fixture record;
begin
  select * into fixture from pg_temp.profile_fixture_ids;
  perform public.set_profile_client_contact_visibility(
    fixture.assigned_employee_id,
    true,
    false
  );
end;
$admin_enables_email_visibility$;

select pg_temp.profile_set_actor(
  (select client_a_id from pg_temp.profile_fixture_ids),
  'aal1'
);

do $client_contact_opt_in$
declare
  fixture record;
  visible_email text;
  visible_phone text;
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  select contact.email, contact.phone
  into visible_email, visible_phone
  from public.list_client_assigned_staff_contact() as contact
  where contact.profile_id = fixture.assigned_employee_id;

  if visible_email is null
    or visible_phone is not null then
    raise exception 'FAIL: The administrator contact opt-in was not respected.';
  end if;

  insert into pg_temp.profile_test_results
  values ('Client contact visibility requires administrator opt-in', true);
end;
$client_contact_opt_in$;

select pg_temp.profile_set_actor(
  (select assigned_employee_id from pg_temp.profile_fixture_ids),
  'aal1'
);

do $assigned_staff_client_profiles$
declare
  fixture record;
  visible_count integer;
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  select count(*)
  into visible_count
  from public.list_assigned_client_user_profiles(fixture.company_a_id)
  where profile_id = fixture.client_a_id;

  if visible_count <> 1 then
    raise exception 'FAIL: Assigned staff could not see their client user profile.';
  end if;

  insert into pg_temp.profile_test_results
  values ('Assigned staff can view their client users', true);
end;
$assigned_staff_client_profiles$;

select pg_temp.profile_set_actor(
  (select company_b_employee_id from pg_temp.profile_fixture_ids),
  'aal1'
);

do $unassigned_staff_denial$
declare
  fixture record;
  visible_count integer;
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  select count(*)
  into visible_count
  from public.list_assigned_client_user_profiles(fixture.company_a_id);

  if visible_count <> 0 then
    raise exception 'FAIL: Staff assigned to Company B saw a Company A client user.';
  end if;

  insert into pg_temp.profile_test_results
  values ('Staff cannot view client users outside their assignments', true);
end;
$unassigned_staff_denial$;

select pg_temp.profile_set_actor(
  (select client_b_id from pg_temp.profile_fixture_ids),
  'aal1'
);

do $company_isolation$
declare
  fixture record;
  visible_count integer;
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  select count(*)
  into visible_count
  from public.list_client_assigned_staff();

  if visible_count <> 1
    or not exists (
      select 1
      from public.list_client_assigned_staff() as staff
      where staff.profile_id = fixture.company_b_employee_id
    )
    or exists (
      select 1
      from public.list_client_assigned_staff() as staff
      where staff.profile_id = fixture.assigned_employee_id
    )
    or public.can_view_profile_avatar(fixture.assigned_employee_id) then
    raise exception 'FAIL: Client B saw Client A assigned staff or photo.';
  end if;

  insert into pg_temp.profile_test_results
  values ('Clients cannot see another company assigned staff', true);
end;
$company_isolation$;

reset role;

do $photo_audit_cleanup$
declare
  fixture record;
  audit_text text;
  old_path constant text := '10000000-0000-4000-8000-000000000001.webp';
  new_path constant text := '20000000-0000-4000-8000-000000000002.webp';
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  if has_function_privilege(
    'authenticated',
    'public.set_profile_avatar_path_by_server(uuid,uuid,text)',
    'EXECUTE'
  ) or not has_function_privilege(
    'service_role',
    'public.set_profile_avatar_path_by_server(uuid,uuid,text)',
    'EXECUTE'
  ) then
    raise exception
      'FAIL: Profile photo path mutation has an unexpected function grant.';
  end if;

  perform public.set_profile_avatar_path_by_server(
    fixture.assigned_employee_id,
    fixture.assigned_employee_id,
    new_path
  );

  if not exists (
    select 1
    from public.profiles as profile
    where profile.id = fixture.assigned_employee_id
      and profile.avatar_path = new_path
  ) or not exists (
    select 1
    from public.profile_photo_cleanup as cleanup
    where cleanup.profile_id = fixture.assigned_employee_id
      and cleanup.storage_path = old_path
      and cleanup.cleaned_at is null
  ) then
    raise exception
      'FAIL: Replaced profile photos were not recorded for cleanup.';
  end if;

  select coalesce(log_row.old_data::text, '')
      || coalesce(log_row.new_data::text, '')
  into audit_text
  from public.audit_logs as log_row
  where log_row.action = 'profile.photo_changed'
    and log_row.entity_id = fixture.assigned_employee_id
  order by log_row.created_at desc
  limit 1;

  if audit_text is null
    or audit_text not ilike '%' || old_path || '%'
    or audit_text not ilike '%' || new_path || '%'
    or audit_text ilike '%Synthetic profile biography%' then
    raise exception
      'FAIL: Photo audit data was missing paths or included bio text.';
  end if;

  insert into pg_temp.profile_test_results
  values (
    'Photo replacement audits paths and queues old objects without bio',
    true
  );
end;
$photo_audit_cleanup$;

select test_name, passed
from pg_temp.profile_test_results
order by test_name;

rollback;
```

### Read-only verification query

```sql
SELECT count(*) AS remaining_profile_test_profiles
FROM public.profiles
WHERE email LIKE 'profile-security-%@example.invalid';
```

**Exact expected result:** The test itself must return exactly 9 result rows, each with passed=true. The read-only cleanup query must return 0.

**If it fails:** Stop and keep the flag off. Save the full error and query result for your reviewer. Do not rerun an already-successful migration, drop existing objects, or attempt manual cleanup. A preflight failure may mean the schema already has part or all of the migration; have the reviewer compare migration history before choosing a safe next step. For a rollback test error, use a fresh SQL Editor query to check whether the transaction was rolled back; never delete business rows to clean up a test.

**Flag afterward:** Keep PROFILES_ENABLED=false until a reviewer and the owner accept the test output.

## 9. Existing Phase 4 services, subscriptions and work tables

**File:** `supabase/migrations/20261207233000_phase4_services_work.sql`

**What and why:** The existing Phase 4 migration creates the services/subscriptions/work tables and RLS. This draft now has a preflight and limits the service catalogue to admins, assigned staff and subscribing clients. If these tables already exist, do not rerun this migration; use the catalogue-scope follow-up instead.

**Click-by-click:** Use the shared SQL Editor steps above. For this file, open `supabase/migrations/20261207233000_phase4_services_work.sql`, paste only this entire file into a fresh query, and click Run once. Reviewer approval and the owner's decision are required before any SQL is run.

### Complete SQL (copied from the draft file)

```sql
begin;

do $preflight$
begin
  if to_regclass('public.clients') is null
    or to_regclass('public.profiles') is null
    or to_regclass('public.staff_assignments') is null
    or to_regclass('public.client_staff_details') is null
    or to_regprocedure('public.is_admin()') is null
    or to_regprocedure('public.is_assigned_to_client(uuid)') is null
    or to_regprocedure('public.user_client_ids()') is null then
    raise exception
      'Preflight failed: apply and verify the foundation and client-security migrations first.';
  end if;

  if to_regclass('public.services') is not null
    or to_regclass('public.client_subscriptions') is not null
    or to_regclass('public.projects') is not null
    or to_regclass('public.project_members') is not null
    or to_regclass('public.tasks') is not null
    or to_regclass('public.time_entries') is not null
    or to_regclass('public.work_requests') is not null then
    raise exception
      'Preflight failed: Phase 4 tables already exist; inspect the migration state and use the catalogue-scope follow-up if needed.';
  end if;
end;
$preflight$;

create table public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
    check (length(trim(name)) between 1 and 160),
  category text not null
    check (category in (
      'customer_care',
      'customer_experience',
      'business_operations',
      'quality_assurance',
      'digital_ai',
      'bookkeeping'
    )),
  description text not null default ''
    check (length(description) <= 4000),
  hourly_rate_usd numeric(12, 2) not null default 0
    check (hourly_rate_usd >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.client_subscriptions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null
    references public.clients (id) on delete restrict,
  service_id uuid not null
    references public.services (id) on delete restrict,
  hours_per_month numeric(8, 2) not null
    check (hours_per_month > 0),
  hourly_rate_usd numeric(12, 2) not null
    check (hourly_rate_usd >= 0),
  start_date date not null,
  end_date date,
  status text not null default 'active'
    check (status in ('active', 'paused', 'ended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, client_id),
  check (end_date is null or end_date >= start_date)
);

create index client_subscriptions_client_status_idx
  on public.client_subscriptions (client_id, status, start_date);
create index client_subscriptions_service_id_idx
  on public.client_subscriptions (service_id);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null
    references public.clients (id) on delete restrict,
  name text not null
    check (length(trim(name)) between 1 and 200),
  description text not null default ''
    check (length(description) <= 8000),
  status text not null default 'planned'
    check (status in ('planned', 'active', 'on_hold', 'completed', 'cancelled')),
  manager_id uuid
    references public.profiles (id) on delete restrict,
  start_date date,
  due_date date,
  progress_percent smallint not null default 0
    check (progress_percent between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, client_id),
  check (due_date is null or start_date is null or due_date >= start_date)
);

create index projects_client_status_idx
  on public.projects (client_id, status);
create index projects_manager_id_idx
  on public.projects (manager_id)
  where manager_id is not null;

create table public.project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null
    references public.projects (id) on delete restrict,
  user_id uuid not null
    references public.profiles (id) on delete restrict,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, user_id)
);

create index project_members_user_active_idx
  on public.project_members (user_id, project_id)
  where ended_at is null;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null
    references public.projects (id) on delete restrict,
  title text not null
    check (length(trim(title)) between 1 and 200),
  description text not null default ''
    check (length(description) <= 8000),
  status text not null default 'todo'
    check (status in ('todo', 'in_progress', 'in_review', 'done')),
  priority text not null default 'normal'
    check (priority in ('low', 'normal', 'high', 'urgent')),
  assignee_id uuid
    references public.profiles (id) on delete restrict,
  due_date date,
  client_visible boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, project_id)
);

create index tasks_project_status_idx
  on public.tasks (project_id, status);
create index tasks_assignee_status_idx
  on public.tasks (assignee_id, status)
  where assignee_id is not null;
create index tasks_client_visible_idx
  on public.tasks (project_id, due_date)
  where client_visible;

create table public.time_entries (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null
    references public.profiles (id) on delete restrict,
  client_id uuid not null
    references public.clients (id) on delete restrict,
  subscription_id uuid not null,
  project_id uuid,
  task_id uuid,
  work_date date not null,
  hours numeric(5, 2) not null
    check (hours > 0 and hours <= 24),
  description text not null default ''
    check (length(description) <= 2000),
  billable boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (subscription_id, client_id)
    references public.client_subscriptions (id, client_id) on delete restrict,
  foreign key (project_id, client_id)
    references public.projects (id, client_id) on delete restrict,
  foreign key (task_id, project_id)
    references public.tasks (id, project_id) on delete restrict,
  check (task_id is null or project_id is not null)
);

create index time_entries_client_date_idx
  on public.time_entries (client_id, work_date);
create index time_entries_subscription_date_idx
  on public.time_entries (subscription_id, work_date);
create index time_entries_employee_date_idx
  on public.time_entries (employee_id, work_date);
create index time_entries_project_date_idx
  on public.time_entries (project_id, work_date)
  where project_id is not null;

create table public.work_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null
    references public.clients (id) on delete restrict,
  submitted_by uuid not null
    references public.profiles (id) on delete restrict,
  title text not null
    check (length(trim(title)) between 1 and 200),
  description text not null
    check (length(trim(description)) between 1 and 8000),
  service_id uuid
    references public.services (id) on delete restrict,
  priority text not null default 'normal'
    check (priority in ('low', 'normal', 'high', 'urgent')),
  status text not null default 'new'
    check (status in ('new', 'reviewing', 'accepted', 'declined', 'converted')),
  converted_project_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (converted_project_id, client_id)
    references public.projects (id, client_id) on delete restrict,
  check (status <> 'converted' or converted_project_id is not null)
);

create index work_requests_client_status_idx
  on public.work_requests (client_id, status, created_at desc);
create index work_requests_service_id_idx
  on public.work_requests (service_id)
  where service_id is not null;

create trigger services_set_updated_at
before update on public.services
for each row
execute function public.set_updated_at();

create trigger client_subscriptions_set_updated_at
before update on public.client_subscriptions
for each row
execute function public.set_updated_at();

create trigger projects_set_updated_at
before update on public.projects
for each row
execute function public.set_updated_at();

create trigger project_members_set_updated_at
before update on public.project_members
for each row
execute function public.set_updated_at();

create trigger tasks_set_updated_at
before update on public.tasks
for each row
execute function public.set_updated_at();

create trigger time_entries_set_updated_at
before update on public.time_entries
for each row
execute function public.set_updated_at();

create trigger work_requests_set_updated_at
before update on public.work_requests
for each row
execute function public.set_updated_at();

create function public.is_assigned_manager_to_client(target_client_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    public.current_user_role() = 'manager'::public.app_role
    and exists (
      select 1
      from public.staff_assignments as assignment
      join public.profiles as profile
        on profile.id = assignment.employee_id
      where assignment.client_id = target_client_id
        and assignment.employee_id = (select auth.uid())
        and assignment.assignment_role = 'manager'
        and assignment.revoked_at is null
        and profile.status = 'active'::public.profile_status
    )
    or (
      public.current_user_role() = 'manager'::public.app_role
      and exists (
        select 1
        from public.client_staff_details as staff_details
        where staff_details.client_id = target_client_id
          and staff_details.account_manager_id = (select auth.uid())
      )
    ),
    false
  );
$$;

create function public.is_project_member(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.project_members as member
    join public.profiles as profile
      on profile.id = member.user_id
    where member.project_id = target_project_id
      and member.user_id = (select auth.uid())
      and member.ended_at is null
      and profile.status = 'active'::public.profile_status
      and profile.role in (
        'manager'::public.app_role,
        'employee'::public.app_role
      )
  );
$$;

create function public.is_assigned_to_project_client(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.projects as project
    where project.id = target_project_id
      and public.is_assigned_to_client(project.client_id)
  );
$$;

create function public.is_project_client(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.projects as project
    where project.id = target_project_id
      and project.client_id in (select public.user_client_ids())
  );
$$;

create function public.can_manage_project(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    public.is_admin()
    or exists (
      select 1
      from public.projects as project
      where project.id = target_project_id
        and public.is_assigned_manager_to_client(project.client_id)
    ),
    false
  );
$$;

create function public.is_subscribed_to_service(target_service_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.client_subscriptions as subscription
    where subscription.service_id = target_service_id
      and subscription.status = 'active'
      and subscription.client_id in (select public.user_client_ids())
  );
$$;

create function public.is_assigned_to_service(target_service_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.client_subscriptions as subscription
    where subscription.service_id = target_service_id
      and public.is_assigned_to_client(subscription.client_id)
  );
$$;

create function public.profile_is_assigned_to_client(
  target_profile_id uuid,
  target_client_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles as profile
    join public.staff_assignments as assignment
      on assignment.employee_id = profile.id
    where profile.id = target_profile_id
      and profile.status = 'active'::public.profile_status
      and profile.role::text = assignment.assignment_role
      and assignment.client_id = target_client_id
      and assignment.revoked_at is null
  )
  or exists (
    select 1
    from public.profiles as profile
    join public.client_staff_details as staff_details
      on staff_details.account_manager_id = profile.id
    where profile.id = target_profile_id
      and profile.role = 'manager'::public.app_role
      and profile.status = 'active'::public.profile_status
      and staff_details.client_id = target_client_id
  );
$$;

create or replace function public.is_project_member(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.project_members as member
    join public.projects as project
      on project.id = member.project_id
    join public.profiles as profile
      on profile.id = member.user_id
    where member.project_id = target_project_id
      and member.user_id = (select auth.uid())
      and member.ended_at is null
      and profile.status = 'active'::public.profile_status
      and profile.role in (
        'manager'::public.app_role,
        'employee'::public.app_role
      )
      and public.profile_is_assigned_to_client(profile.id, project.client_id)
  );
$$;

create function public.ensure_project_manager_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.manager_id is null then
    return new;
  end if;

  if not exists (
    select 1
    from public.profiles as profile
    join public.staff_assignments as assignment
      on assignment.employee_id = profile.id
    where profile.id = new.manager_id
      and profile.role = 'manager'::public.app_role
      and profile.status = 'active'::public.profile_status
      and assignment.client_id = new.client_id
      and assignment.assignment_role = 'manager'
      and assignment.revoked_at is null
  ) and not exists (
    select 1
    from public.profiles as profile
    join public.client_staff_details as staff_details
      on staff_details.account_manager_id = profile.id
    where profile.id = new.manager_id
      and profile.role = 'manager'::public.app_role
      and profile.status = 'active'::public.profile_status
      and staff_details.client_id = new.client_id
  ) then
    raise exception 'Project managers must be active managers assigned to the client';
  end if;

  return new;
end;
$$;

create trigger projects_manager_assignment_guard
before insert or update of manager_id, client_id on public.projects
for each row
execute function public.ensure_project_manager_assignment();

create function public.ensure_subscription_service()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin()
    and (
      (tg_op = 'INSERT' and new.hourly_rate_usd <> 0)
      or (
        tg_op = 'UPDATE'
        and new.hourly_rate_usd is distinct from old.hourly_rate_usd
      )
    ) then
    raise exception 'Only an AAL2 administrator may set subscription rate snapshots';
  end if;

  if tg_op = 'UPDATE' and new.client_id is distinct from old.client_id then
    raise exception 'A subscription cannot be moved to another client';
  end if;

  if tg_op = 'INSERT' or new.service_id is distinct from old.service_id then
    if not exists (
      select 1
      from public.services as service
      where service.id = new.service_id
        and service.active
    ) then
      raise exception 'New subscriptions require an active service';
    end if;
  end if;

  return new;
end;
$$;

create trigger client_subscriptions_service_guard
before insert or update of client_id, service_id, hourly_rate_usd
on public.client_subscriptions
for each row
execute function public.ensure_subscription_service();

create function public.ensure_project_client_immutable()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.client_id is distinct from old.client_id then
    raise exception 'A project cannot be moved to another client';
  end if;

  return new;
end;
$$;

create trigger projects_client_immutable
before update of client_id on public.projects
for each row
execute function public.ensure_project_client_immutable();

create function public.ensure_project_member_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.ended_at is not null then
    return new;
  end if;

  if not exists (
    select 1
    from public.projects as project
    join public.profiles as profile
      on profile.id = new.user_id
    where project.id = new.project_id
      and profile.status = 'active'::public.profile_status
      and profile.role in (
        'manager'::public.app_role,
        'employee'::public.app_role
      )
      and public.profile_is_assigned_to_client(profile.id, project.client_id)
  ) then
    raise exception 'Project members must be active staff assigned to the project client';
  end if;

  return new;
end;
$$;

create trigger project_members_assignment_guard
before insert or update of project_id, user_id, ended_at on public.project_members
for each row
execute function public.ensure_project_member_assignment();

create function public.ensure_task_assignee_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assignee_id is null then
    return new;
  end if;

  if not exists (
    select 1
    from public.projects as project
    join public.profiles as profile
      on profile.id = new.assignee_id
    where project.id = new.project_id
      and profile.status = 'active'::public.profile_status
      and profile.role in (
        'manager'::public.app_role,
        'employee'::public.app_role
      )
      and public.profile_is_assigned_to_client(profile.id, project.client_id)
  ) then
    raise exception 'Task assignees must be active staff assigned to the project client';
  end if;

  return new;
end;
$$;

create trigger tasks_assignee_assignment_guard
before insert or update of project_id, assignee_id on public.tasks
for each row
execute function public.ensure_task_assignee_assignment();

create function public.ensure_time_entry_links()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  subscription_start date;
  subscription_end date;
  subscription_status text;
  employee_role public.app_role;
  employee_status public.profile_status;
begin
  select subscription.start_date, subscription.end_date, subscription.status
  into subscription_start, subscription_end, subscription_status
  from public.client_subscriptions as subscription
  where subscription.id = new.subscription_id
    and subscription.client_id = new.client_id;

  if not found
    or subscription_status <> 'active'
    or new.work_date < subscription_start
    or (subscription_end is not null and new.work_date > subscription_end) then
    raise exception 'Time entries must use an active subscription for the same client and work date';
  end if;

  select profile.role, profile.status
  into employee_role, employee_status
  from public.profiles as profile
  where profile.id = new.employee_id;

  if not found
    or employee_role not in (
      'manager'::public.app_role,
      'employee'::public.app_role
    )
    or employee_status <> 'active'::public.profile_status then
    raise exception 'Time entries require an active manager or employee profile';
  end if;

  if not public.profile_is_assigned_to_client(new.employee_id, new.client_id) then
    raise exception 'Time-entry employees must be assigned to the same client';
  end if;

  if new.project_id is not null
    and not exists (
      select 1
      from public.projects as project
      where project.id = new.project_id
        and project.client_id = new.client_id
    ) then
    raise exception 'Time entry project must belong to the same client';
  end if;

  if new.task_id is not null
    and not exists (
      select 1
      from public.tasks as task
      where task.id = new.task_id
        and task.project_id = new.project_id
    ) then
    raise exception 'Time entry task must belong to the selected project';
  end if;

  return new;
end;
$$;

create trigger time_entries_link_guard
before insert or update of employee_id, client_id, subscription_id, project_id, task_id, work_date
on public.time_entries
for each row
execute function public.ensure_time_entry_links();

create function public.ensure_work_request_conversion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
    and (
      new.client_id is distinct from old.client_id
      or new.submitted_by is distinct from old.submitted_by
    ) then
    raise exception 'A work request cannot be moved to another client or submitter';
  end if;

  if tg_op = 'UPDATE' and old.status = 'converted'
    and new.status is distinct from old.status then
    raise exception 'A converted work request cannot change status';
  end if;

  if tg_op = 'UPDATE'
    and new.status = 'converted'
    and old.status <> 'accepted' then
    raise exception 'Only an accepted work request can be converted';
  end if;

  if tg_op = 'UPDATE'
    and new.converted_project_id is distinct from old.converted_project_id
    and (
      old.status <> 'accepted'
      or new.status <> 'converted'
      or old.converted_project_id is not null
      or new.converted_project_id is null
    ) then
    raise exception 'A work request project link can only be set during conversion';
  end if;

  if new.converted_project_id is not null
    and not exists (
      select 1
      from public.projects as project
      where project.id = new.converted_project_id
        and project.client_id = new.client_id
    ) then
    raise exception 'Converted project must belong to the same client as the work request';
  end if;

  if tg_op = 'INSERT'
    and not exists (
      select 1
      from public.profiles as profile
      where profile.id = new.submitted_by
        and profile.role = 'client'::public.app_role
        and profile.status = 'active'::public.profile_status
    ) then
    raise exception 'Work requests must be submitted by an active client profile';
  end if;

  if (tg_op = 'INSERT' or new.service_id is distinct from old.service_id)
    and new.service_id is not null
    and not exists (
      select 1
      from public.services as service
      where service.id = new.service_id
        and service.active
    ) then
    raise exception 'Work requests can reference only an active service';
  end if;

  return new;
end;
$$;

create trigger work_requests_guard
before insert or update of
  client_id, submitted_by, service_id, converted_project_id, status
on public.work_requests
for each row
execute function public.ensure_work_request_conversion();

create function public.client_monthly_service_usage(target_month date)
returns table (
  service_id uuid,
  service_name text,
  hours_per_month numeric,
  hours_used numeric,
  hours_remaining numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  with month_window as (
    select
      date_trunc('month', target_month::timestamp)::date as month_start,
      (date_trunc('month', target_month::timestamp) + interval '1 month')::date as next_month
  ),
  usage as (
    select
      entry.subscription_id,
      sum(entry.hours) as hours_used
    from public.time_entries as entry
    cross join month_window
    where entry.client_id in (select public.user_client_ids())
      and entry.work_date >= month_window.month_start
      and entry.work_date < month_window.next_month
    group by entry.subscription_id
  )
  select
    service.id,
    service.name,
    subscription.hours_per_month,
    coalesce(usage.hours_used, 0)::numeric,
    subscription.hours_per_month - coalesce(usage.hours_used, 0)
  from public.client_subscriptions as subscription
  join public.services as service
    on service.id = subscription.service_id
  cross join month_window
  left join usage
    on usage.subscription_id = subscription.id
  where public.current_user_role() = 'client'::public.app_role
    and subscription.client_id in (select public.user_client_ids())
    and subscription.status = 'active'
    and subscription.start_date < month_window.next_month
    and (subscription.end_date is null or subscription.end_date >= month_window.month_start)
  order by service.name;
$$;

create function public.admin_service_rate_cards()
returns table (
  id uuid,
  name text,
  hourly_rate_usd numeric,
  active boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select service.id, service.name, service.hourly_rate_usd, service.active
  from public.services as service
  where public.is_admin();
$$;

create function public.admin_subscription_rate_cards()
returns table (
  id uuid,
  client_id uuid,
  service_id uuid,
  hours_per_month numeric,
  hourly_rate_usd numeric,
  monthly_cost_usd numeric,
  start_date date,
  end_date date,
  status text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    subscription.id,
    subscription.client_id,
    subscription.service_id,
    subscription.hours_per_month,
    subscription.hourly_rate_usd,
    subscription.hours_per_month * subscription.hourly_rate_usd,
    subscription.start_date,
    subscription.end_date,
    subscription.status
  from public.client_subscriptions as subscription
  where public.is_admin();
$$;

create function public.list_project_staff(target_client_id uuid)
returns table (
  id uuid,
  full_name text,
  role public.app_role,
  job_title text
)
language sql
stable
security definer
set search_path = ''
as $$
  select profile.id, profile.full_name, profile.role, profile.job_title
  from public.profiles as profile
  where (
      public.is_admin()
      or public.is_assigned_manager_to_client(target_client_id)
    )
    and profile.status = 'active'::public.profile_status
    and profile.role in (
      'manager'::public.app_role,
      'employee'::public.app_role
    )
    and public.profile_is_assigned_to_client(profile.id, target_client_id)
  order by profile.role, profile.full_name, profile.id;
$$;

create function public.convert_work_request_to_project(target_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_row public.work_requests%rowtype;
  new_project_id uuid;
begin
  select request.*
  into request_row
  from public.work_requests as request
  where request.id = target_request_id
  for update;

  if not found then
    raise exception 'Work request is unavailable';
  end if;

  if not (
    public.is_admin()
    or public.is_assigned_manager_to_client(request_row.client_id)
  ) then
    raise exception 'Only an administrator or assigned manager can convert requests';
  end if;

  if request_row.status = 'converted'
    and request_row.converted_project_id is not null then
    return request_row.converted_project_id;
  end if;

  if request_row.status <> 'accepted' then
    raise exception 'Only accepted work requests can be converted';
  end if;

  insert into public.projects (
    client_id,
    name,
    description,
    status,
    progress_percent
  )
  values (
    request_row.client_id,
    request_row.title,
    request_row.description,
    'planned',
    0
  )
  returning id into new_project_id;

  update public.work_requests
  set status = 'converted',
      converted_project_id = new_project_id
  where id = request_row.id;

  if not found then
    raise exception 'Work request conversion could not be completed';
  end if;

  return new_project_id;
end;
$$;

revoke all on function public.is_assigned_manager_to_client(uuid)
  from public, anon, service_role;
revoke all on function public.is_project_member(uuid)
  from public, anon, service_role;
revoke all on function public.is_assigned_to_project_client(uuid)
  from public, anon, service_role;
revoke all on function public.is_project_client(uuid)
  from public, anon, service_role;
revoke all on function public.can_manage_project(uuid)
  from public, anon, service_role;
revoke all on function public.is_subscribed_to_service(uuid)
  from public, anon, service_role;
revoke all on function public.is_assigned_to_service(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.profile_is_assigned_to_client(uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.ensure_project_manager_assignment()
  from public, anon, authenticated, service_role;
revoke all on function public.ensure_subscription_service()
  from public, anon, authenticated, service_role;
revoke all on function public.ensure_project_client_immutable()
  from public, anon, authenticated, service_role;
revoke all on function public.ensure_project_member_assignment()
  from public, anon, authenticated, service_role;
revoke all on function public.ensure_task_assignee_assignment()
  from public, anon, authenticated, service_role;
revoke all on function public.ensure_time_entry_links()
  from public, anon, authenticated, service_role;
revoke all on function public.ensure_work_request_conversion()
  from public, anon, authenticated, service_role;
revoke all on function public.client_monthly_service_usage(date)
  from public, anon, service_role;
revoke all on function public.admin_service_rate_cards()
  from public, anon, service_role;
revoke all on function public.admin_subscription_rate_cards()
  from public, anon, service_role;
revoke all on function public.list_project_staff(uuid)
  from public, anon, service_role;
revoke all on function public.convert_work_request_to_project(uuid)
  from public, anon, service_role;

grant execute on function public.is_assigned_manager_to_client(uuid)
  to authenticated;
grant execute on function public.is_project_member(uuid)
  to authenticated;
grant execute on function public.is_assigned_to_project_client(uuid)
  to authenticated;
grant execute on function public.is_project_client(uuid)
  to authenticated;
grant execute on function public.can_manage_project(uuid)
  to authenticated;
grant execute on function public.is_subscribed_to_service(uuid)
  to authenticated;
grant execute on function public.is_assigned_to_service(uuid)
  to authenticated;
grant execute on function public.client_monthly_service_usage(date)
  to authenticated;
grant execute on function public.admin_service_rate_cards()
  to authenticated;
grant execute on function public.admin_subscription_rate_cards()
  to authenticated;
grant execute on function public.list_project_staff(uuid)
  to authenticated;
grant execute on function public.convert_work_request_to_project(uuid)
  to authenticated;

alter table public.services enable row level security;
alter table public.client_subscriptions enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.tasks enable row level security;
alter table public.time_entries enable row level security;
alter table public.work_requests enable row level security;

revoke all on table public.services
  from public, anon, authenticated, service_role;
revoke all on table public.client_subscriptions
  from public, anon, authenticated, service_role;
revoke all on table public.projects
  from public, anon, authenticated, service_role;
revoke all on table public.project_members
  from public, anon, authenticated, service_role;
revoke all on table public.tasks
  from public, anon, authenticated, service_role;
revoke all on table public.time_entries
  from public, anon, authenticated, service_role;
revoke all on table public.work_requests
  from public, anon, authenticated, service_role;

grant select (id, name, category, description, active, created_at, updated_at)
  on table public.services to authenticated;
grant insert (name, category, description, hourly_rate_usd, active)
  on table public.services to authenticated;
grant update (name, category, description, hourly_rate_usd, active)
  on table public.services to authenticated;

grant select (
  id, client_id, service_id, hours_per_month, start_date, end_date, status,
  created_at, updated_at
) on table public.client_subscriptions to authenticated;
grant insert (
  client_id, service_id, hours_per_month, hourly_rate_usd, start_date, end_date, status
) on table public.client_subscriptions to authenticated;
grant update (
  client_id, service_id, hours_per_month, hourly_rate_usd, start_date, end_date, status
) on table public.client_subscriptions to authenticated;

grant select, insert, update on table public.projects to authenticated;
grant select, insert, update on table public.project_members to authenticated;
grant select, insert, update on table public.tasks to authenticated;
grant select, insert, update on table public.time_entries to authenticated;
grant select, insert on table public.work_requests to authenticated;
grant update (status) on table public.work_requests to authenticated;

create policy services_select_authorized
  on public.services
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (select public.is_assigned_to_service(id))
    or (active and (select public.is_subscribed_to_service(id)))
  );

create policy services_insert_admin
  on public.services
  for insert
  to authenticated
  with check ((select public.is_admin()));

create policy services_update_admin
  on public.services
  for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy client_subscriptions_select_authorized
  on public.client_subscriptions
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
    or (
      (select public.current_user_role()) = 'employee'::public.app_role
      and (select public.is_assigned_to_client(client_id))
    )
    or client_id in (select public.user_client_ids())
  );

create policy client_subscriptions_insert_authorized
  on public.client_subscriptions
  for insert
  to authenticated
  with check (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
  );

create policy client_subscriptions_update_authorized
  on public.client_subscriptions
  for update
  to authenticated
  using (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
  )
  with check (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
  );

create policy projects_select_authorized
  on public.projects
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (select public.is_assigned_to_client(client_id))
    or client_id in (select public.user_client_ids())
  );

create policy projects_insert_authorized
  on public.projects
  for insert
  to authenticated
  with check (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
  );

create policy projects_update_authorized
  on public.projects
  for update
  to authenticated
  using (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
  )
  with check (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
  );

create policy project_members_select_staff
  on public.project_members
  for select
  to authenticated
  using (
    (select public.can_manage_project(project_id))
    or (
      user_id = (select auth.uid())
      and (select public.is_project_member(project_id))
    )
  );

create policy project_members_insert_manager
  on public.project_members
  for insert
  to authenticated
  with check ((select public.can_manage_project(project_id)));

create policy project_members_update_manager
  on public.project_members
  for update
  to authenticated
  using ((select public.can_manage_project(project_id)))
  with check ((select public.can_manage_project(project_id)));

create policy tasks_select_authorized
  on public.tasks
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (select public.can_manage_project(project_id))
    or (
      assignee_id = (select auth.uid())
      and (select public.is_project_member(project_id))
    )
    or (
      client_visible
      and (select public.is_project_client(project_id))
    )
  );

create policy tasks_insert_manager
  on public.tasks
  for insert
  to authenticated
  with check ((select public.can_manage_project(project_id)));

create policy tasks_update_manager
  on public.tasks
  for update
  to authenticated
  using ((select public.can_manage_project(project_id)))
  with check ((select public.can_manage_project(project_id)));

create policy time_entries_select_staff
  on public.time_entries
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (
      (select public.is_assigned_manager_to_client(client_id))
    )
    or (
      employee_id = (select auth.uid())
      and (select public.current_user_role()) = 'employee'::public.app_role
      and (select public.is_assigned_to_client(client_id))
    )
  );

create policy time_entries_insert_authorized
  on public.time_entries
  for insert
  to authenticated
  with check (
    (select public.is_admin())
    or (
      employee_id = (select auth.uid())
      and (select public.current_user_role()) in (
        'manager'::public.app_role,
        'employee'::public.app_role
      )
      and (select public.is_assigned_to_client(client_id))
    )
  );

create policy time_entries_update_manager
  on public.time_entries
  for update
  to authenticated
  using (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
  )
  with check (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
  );

create policy work_requests_select_authorized
  on public.work_requests
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
    or client_id in (select public.user_client_ids())
  );

create policy work_requests_insert_client
  on public.work_requests
  for insert
  to authenticated
  with check (
    (select public.current_user_role()) = 'client'::public.app_role
    and client_id in (select public.user_client_ids())
    and submitted_by = (select auth.uid())
    and status = 'new'
    and converted_project_id is null
  );

create policy work_requests_update_manager
  on public.work_requests
  for update
  to authenticated
  using (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
  )
  with check (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
  );

commit;
```

### Read-only verification query

```sql
SELECT
  (
    SELECT count(*) = 7 FROM pg_catalog.pg_class AS relation
    WHERE relation.oid IN ('public.services'::regclass, 'public.client_subscriptions'::regclass, 'public.projects'::regclass, 'public.project_members'::regclass, 'public.tasks'::regclass, 'public.time_entries'::regclass, 'public.work_requests'::regclass)
      AND relation.relrowsecurity
  ) AS rls_enabled_on_all_phase4_tables,
  EXISTS (SELECT 1 FROM pg_catalog.pg_policy AS policy WHERE policy.polrelid = 'public.services'::regclass AND policy.polname = 'services_select_authorized' AND policy.polqual::text ILIKE '%is_assigned_to_service%') AS scoped_catalogue_policy_present;
```

**Exact expected result:** Exactly one row: rls_enabled_on_all_phase4_tables=true, scoped_catalogue_policy_present=true.

**If it fails:** Stop and keep the flag off. Save the full error and query result for your reviewer. Do not rerun an already-successful migration, drop existing objects, or attempt manual cleanup. A preflight failure may mean the schema already has part or all of the migration; have the reviewer compare migration history before choosing a safe next step. For a rollback test error, use a fresh SQL Editor query to check whether the transaction was rolled back; never delete business rows to clean up a test.

**Historical flag guidance (superseded):** The catalogue-scope SQL was applied and the local-only test passed on 2026-12-09. `PHASE4_ENABLED=true` is set only in local `.env.local`.

## 10. Phase 4 catalogue-scope follow-up

**File:** `supabase/migrations/20261209090200_phase4_service_catalogue_visibility.sql`

**What and why:** For a database where the original Phase 4 migration is already applied, replaces the catalogue policy so admins see all services, assigned staff see only services tied to assigned clients, clients see active subscribed services, and unassigned staff see none.

**Click-by-click:** Use the shared SQL Editor steps above. For this file, open `supabase/migrations/20261209090200_phase4_service_catalogue_visibility.sql`, paste only this entire file into a fresh query, and click Run once. Reviewer approval and the owner's decision are required before any SQL is run.

### Complete SQL (copied from the draft file)

```sql
begin;

do $preflight$
begin
  if to_regclass('public.services') is null
    or to_regclass('public.client_subscriptions') is null
    or to_regclass('public.staff_assignments') is null
    or to_regclass('public.client_staff_details') is null
    or to_regprocedure('public.is_admin()') is null
    or to_regprocedure('public.is_assigned_to_client(uuid)') is null
    or to_regprocedure('public.is_subscribed_to_service(uuid)') is null then
    raise exception
      'Preflight failed: apply and verify the Phase 4 services migration first.';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_class as relation
    where relation.oid = 'public.services'::regclass
      and relation.relrowsecurity
  ) or not exists (
    select 1
    from pg_catalog.pg_policy as policy
    where policy.polrelid = 'public.services'::regclass
      and policy.polname = 'services_select_authorized'
  ) then
    raise exception
      'Preflight failed: the services RLS policy is missing or disabled.';
  end if;
end;
$preflight$;

create or replace function public.is_assigned_to_service(
  target_service_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.client_subscriptions as subscription
    where subscription.service_id = target_service_id
      and public.is_assigned_to_client(subscription.client_id)
  );
$$;

drop policy services_select_authorized
  on public.services;

create policy services_select_authorized
  on public.services
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (select public.is_assigned_to_service(id))
    or (active and (select public.is_subscribed_to_service(id)))
  );

revoke all on function public.is_assigned_to_service(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.is_assigned_to_service(uuid)
  to authenticated;

commit;
```

### Read-only verification query

```sql
SELECT
  EXISTS (SELECT 1 FROM pg_catalog.pg_policy AS policy WHERE policy.polrelid = 'public.services'::regclass AND policy.polname = 'services_select_authorized' AND policy.polqual::text ILIKE '%is_admin%' AND policy.polqual::text ILIKE '%is_assigned_to_service%' AND policy.polqual::text ILIKE '%is_subscribed_to_service%' AND policy.polqual::text NOT ILIKE '%is_staff%') AS policy_scopes_all_actor_types,
  has_function_privilege('authenticated', 'public.is_assigned_to_service(uuid)', 'EXECUTE') AS authenticated_can_use_policy_function,
  NOT has_function_privilege('anon', 'public.is_assigned_to_service(uuid)', 'EXECUTE') AS anon_denied,
  NOT has_function_privilege('service_role', 'public.is_assigned_to_service(uuid)', 'EXECUTE') AS service_role_denied;
```

**Exact expected result:** Exactly one row; all four columns are true.

**If it fails:** Stop and keep the flag off. Save the full error and query result for your reviewer. Do not rerun an already-successful migration, drop existing objects, or attempt manual cleanup. A preflight failure may mean the schema already has part or all of the migration; have the reviewer compare migration history before choosing a safe next step. For a rollback test error, use a fresh SQL Editor query to check whether the transaction was rolled back; never delete business rows to clean up a test.

**Historical flag guidance (superseded):** The catalogue-scope SQL and local-only test passed on 2026-12-09. `PHASE4_ENABLED=true` is set only in local `.env.local`.

## 11. Phase 4 local-only rollback security test

**File:** `supabase/tests/phase4_security_local.sql`

**What and why:** Checks Phase 4 RLS, client isolation, assigned/unassigned service-catalogue visibility, time-entry/workflow rules, and rate privacy. The test is explicitly guarded for its local PGlite harness and rolls back. It contains 27 result assertions.

**How to run:** Do not run this SQL in Supabase SQL Editor or against any hosted database. From the repository root, run `npm run test:phase4:local`. The runner creates a fresh in-memory PGlite database, installs local-only Supabase Auth stubs, applies the required foundation/client/Phase 4 migrations, sets `phase4.local_only_test=on`, and executes this file. It has no hosted database configuration or connection path. The SQL test raises an exception without the runner's local-only setting.

### Complete SQL (copied from the draft file)

```sql
-- Local-only Phase 4 RLS test. The runner must set phase4.local_only_test=on.
-- Uses synthetic fixtures and rolls the entire transaction back.
-- Do not run this file against either hosted Supabase project.
begin;

do $local_only_guard$
begin
  if current_setting('phase4.local_only_test', true) is distinct from 'on' then
    raise exception 'Stopped: this test is restricted to the local PGlite runner.';
  end if;
end;
$local_only_guard$;

do $preflight$
begin
  if to_regclass('public.services') is null
    or to_regclass('public.client_subscriptions') is null
    or to_regclass('public.projects') is null
    or to_regclass('public.project_members') is null
    or to_regclass('public.tasks') is null
    or to_regclass('public.time_entries') is null
    or to_regclass('public.work_requests') is null
    or to_regprocedure('public.is_assigned_to_service(uuid)') is null then
    raise exception
      'Draft test stopped: apply and verify the Phase 4 migrations first.';
  end if;
end;
$preflight$;

create temporary table phase4_fixture_ids (
  admin_id uuid not null,
  client_a_id uuid not null,
  client_b_id uuid not null,
  invited_client_id uuid not null,
  suspended_client_id uuid not null,
  manager_a_id uuid not null,
  employee_a_id uuid not null,
  employee_b_id uuid not null,
  unassigned_employee_id uuid not null,
  service_a_id uuid not null,
  service_b_id uuid not null,
  subscription_a_id uuid not null,
  subscription_b_id uuid not null,
  project_a_id uuid not null,
  project_b_id uuid not null,
  visible_task_a_id uuid not null,
  internal_task_a_id uuid not null,
  other_task_a_id uuid not null,
  visible_task_b_id uuid not null,
  request_a_id uuid not null,
  request_b_id uuid not null
) on commit drop;

insert into phase4_fixture_ids
select
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  gen_random_uuid();

insert into auth.users (id, aud, role, email, email_confirmed_at)
select fixture.user_id, 'authenticated', 'authenticated',
       fixture.email, now()
from phase4_fixture_ids as ids
cross join lateral (
  values
    (ids.admin_id, 'phase4-rollback-admin@example.invalid'),
    (ids.client_a_id, 'phase4-rollback-client-a@example.invalid'),
    (ids.client_b_id, 'phase4-rollback-client-b@example.invalid'),
    (ids.invited_client_id, 'phase4-rollback-invited@example.invalid'),
    (ids.suspended_client_id, 'phase4-rollback-suspended@example.invalid'),
    (ids.manager_a_id, 'phase4-rollback-manager-a@example.invalid'),
    (ids.employee_a_id, 'phase4-rollback-employee-a@example.invalid'),
    (ids.employee_b_id, 'phase4-rollback-employee-b@example.invalid'),
    (ids.unassigned_employee_id, 'phase4-rollback-unassigned@example.invalid')
) as fixture(user_id, email);

insert into public.profiles (id, email, role, status)
select fixture.user_id, fixture.email, fixture.profile_role, fixture.profile_status
from phase4_fixture_ids as ids
cross join lateral (
  values
    (ids.admin_id, 'phase4-rollback-admin@example.invalid', 'admin'::public.app_role, 'active'::public.profile_status),
    (ids.client_a_id, 'phase4-rollback-client-a@example.invalid', 'client'::public.app_role, 'active'::public.profile_status),
    (ids.client_b_id, 'phase4-rollback-client-b@example.invalid', 'client'::public.app_role, 'active'::public.profile_status),
    (ids.invited_client_id, 'phase4-rollback-invited@example.invalid', 'client'::public.app_role, 'invited'::public.profile_status),
    (ids.suspended_client_id, 'phase4-rollback-suspended@example.invalid', 'client'::public.app_role, 'active'::public.profile_status),
    (ids.manager_a_id, 'phase4-rollback-manager-a@example.invalid', 'manager'::public.app_role, 'active'::public.profile_status),
    (ids.employee_a_id, 'phase4-rollback-employee-a@example.invalid', 'employee'::public.app_role, 'active'::public.profile_status),
    (ids.employee_b_id, 'phase4-rollback-employee-b@example.invalid', 'employee'::public.app_role, 'active'::public.profile_status),
    (ids.unassigned_employee_id, 'phase4-rollback-unassigned@example.invalid', 'employee'::public.app_role, 'active'::public.profile_status)
) as fixture(user_id, email, profile_role, profile_status);

insert into public.clients (id, company_name)
select ids.client_a_id, '[PHASE 4 ROLLBACK TEST] Company A'
from phase4_fixture_ids as ids
union all
select ids.client_b_id, '[PHASE 4 ROLLBACK TEST] Company B'
from phase4_fixture_ids as ids;

update public.client_staff_details
set status = 'active'
where client_id in (
  select ids.client_a_id from phase4_fixture_ids as ids
  union all
  select ids.client_b_id from phase4_fixture_ids as ids
);

insert into public.client_users (client_id, user_id)
select ids.client_a_id, ids.client_a_id from phase4_fixture_ids as ids
union all
select ids.client_a_id, ids.invited_client_id from phase4_fixture_ids as ids
union all
select ids.client_a_id, ids.suspended_client_id from phase4_fixture_ids as ids
union all
select ids.client_b_id, ids.client_b_id from phase4_fixture_ids as ids;

update public.profiles
set status = 'suspended'
where id in (select ids.suspended_client_id from phase4_fixture_ids as ids);

insert into public.staff_assignments (
  employee_id, client_id, assignment_role, assigned_by
)
select ids.manager_a_id, ids.client_a_id, 'manager', ids.admin_id
from phase4_fixture_ids as ids
union all
select ids.employee_a_id, ids.client_a_id, 'employee', ids.admin_id
from phase4_fixture_ids as ids
union all
select ids.employee_b_id, ids.client_b_id, 'employee', ids.admin_id
from phase4_fixture_ids as ids;

select set_config('request.jwt.claim.sub', admin_id::text, true)
from phase4_fixture_ids;
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);

insert into public.services (
  id, name, category, description, hourly_rate_usd
)
select ids.service_a_id, '[TEST] Service A', 'customer_care', 'Synthetic local fixture', 1.00
from phase4_fixture_ids as ids
union all
select ids.service_b_id, '[TEST] Service B', 'quality_assurance', 'Synthetic local fixture', 2.00
from phase4_fixture_ids as ids;

insert into public.client_subscriptions (
  id, client_id, service_id, hours_per_month, hourly_rate_usd, start_date
)
select
  ids.subscription_a_id, ids.client_a_id, ids.service_a_id, 10, 3.00,
  date_trunc('month', current_date::timestamp)::date
from phase4_fixture_ids as ids
union all
select
  ids.subscription_b_id, ids.client_b_id, ids.service_b_id, 20, 4.00,
  date_trunc('month', current_date::timestamp)::date
from phase4_fixture_ids as ids;

insert into public.projects (
  id, client_id, name, manager_id, status
)
select ids.project_a_id, ids.client_a_id, '[TEST] Project A', ids.manager_a_id, 'active'
from phase4_fixture_ids as ids
union all
select ids.project_b_id, ids.client_b_id, '[TEST] Project B', null, 'active'
from phase4_fixture_ids as ids;

insert into public.project_members (project_id, user_id)
select ids.project_a_id, ids.employee_a_id from phase4_fixture_ids as ids
union all
select ids.project_b_id, ids.employee_b_id from phase4_fixture_ids as ids;

insert into public.tasks (
  id, project_id, title, assignee_id, client_visible
)
select ids.visible_task_a_id, ids.project_a_id, '[TEST] Visible task A', ids.employee_a_id, true
from phase4_fixture_ids as ids
union all
select ids.internal_task_a_id, ids.project_a_id, '[TEST] Internal task A', ids.employee_a_id, false
from phase4_fixture_ids as ids
union all
select ids.other_task_a_id, ids.project_a_id, '[TEST] Other task A', null, false
from phase4_fixture_ids as ids
union all
select ids.visible_task_b_id, ids.project_b_id, '[TEST] Visible task B', ids.employee_b_id, true
from phase4_fixture_ids as ids;

insert into public.time_entries (
  employee_id, client_id, subscription_id, project_id, task_id,
  work_date, hours, description
)
select
  ids.employee_a_id, ids.client_a_id, ids.subscription_a_id,
  ids.project_a_id, ids.visible_task_a_id, current_date, 4.50, 'Synthetic local hours'
from phase4_fixture_ids as ids
union all
select
  ids.employee_b_id, ids.client_b_id, ids.subscription_b_id,
  ids.project_b_id, ids.visible_task_b_id, current_date, 7.00, 'Synthetic local hours'
from phase4_fixture_ids as ids;

insert into public.work_requests (
  id, client_id, submitted_by, title, description
)
select ids.request_a_id, ids.client_a_id, ids.client_a_id, '[TEST] Request A', 'Synthetic local request'
from phase4_fixture_ids as ids
union all
select ids.request_b_id, ids.client_b_id, ids.client_b_id, '[TEST] Request B', 'Synthetic local request'
from phase4_fixture_ids as ids;

create temporary table phase4_test_results (
  test_name text primary key,
  passed boolean not null
) on commit drop;
grant insert on phase4_test_results to authenticated;
grant select on phase4_fixture_ids to authenticated;

do $schema_privilege_checks$
declare
  table_name text;
  rls_count integer;
begin
  select count(*)
  into rls_count
  from pg_catalog.pg_class as relation
  where relation.oid in (
    'public.services'::regclass,
    'public.client_subscriptions'::regclass,
    'public.time_entries'::regclass,
    'public.projects'::regclass,
    'public.project_members'::regclass,
    'public.tasks'::regclass,
    'public.work_requests'::regclass
  )
    and relation.relrowsecurity;

  if rls_count <> 7 then
    raise exception 'FAIL: RLS is not enabled on all seven Phase 4 tables.';
  end if;

  insert into phase4_test_results values ('RLS enabled on all seven Phase 4 tables', true);

  foreach table_name in array array[
    'services', 'client_subscriptions', 'time_entries', 'projects',
    'project_members', 'tasks', 'work_requests'
  ]
  loop
    if has_table_privilege('anon', 'public.' || table_name, 'SELECT')
      or has_table_privilege('anon', 'public.' || table_name, 'INSERT')
      or has_table_privilege('anon', 'public.' || table_name, 'UPDATE')
      or has_table_privilege('service_role', 'public.' || table_name, 'SELECT')
      or has_table_privilege('service_role', 'public.' || table_name, 'INSERT')
      or has_table_privilege('service_role', 'public.' || table_name, 'UPDATE')
      or has_table_privilege('authenticated', 'public.' || table_name, 'DELETE') then
      raise exception 'FAIL: Unexpected table privilege on public.% .', table_name;
    end if;
  end loop;

  if has_column_privilege(
    'authenticated',
    'public.work_requests',
    'converted_project_id',
    'UPDATE'
  ) then
    raise exception 'FAIL: Authenticated users can directly set a converted project link.';
  end if;

  if not has_column_privilege(
    'authenticated',
    'public.work_requests',
    'status',
    'UPDATE'
  ) then
    raise exception 'FAIL: Authenticated staff cannot update request status.';
  end if;

  insert into phase4_test_results values (
    'No anon or service_role access, no DELETE grants, and conversion links are protected',
    true
  );
end;
$schema_privilege_checks$;

set local role authenticated;
select set_config('request.jwt.claim.sub', admin_id::text, true)
from phase4_fixture_ids;
do $admin_catalogue_check$
declare
  row_count integer;
begin
  select count(id) into row_count from public.services;
  if row_count <> 2 then
    raise exception 'FAIL: An administrator cannot see the full service catalogue.';
  end if;
end;
$admin_catalogue_check$;

select set_config('request.jwt.claim.sub', client_a_id::text, true)
from phase4_fixture_ids;
select set_config('request.jwt.claims', '{"aal":"aal1"}', true);

do $client_a_checks$
declare
  row_count integer;
  affected_rows integer;
  usage_hours numeric;
  expected_project uuid;
  expected_task uuid;
  expected_request uuid;
  expected_service uuid;
  blocked boolean := false;
begin
  select project_a_id, visible_task_a_id, request_a_id, service_a_id
  into expected_project, expected_task, expected_request, expected_service
  from phase4_fixture_ids;

  select count(id) into row_count from public.client_subscriptions;
  if row_count <> 1 then
    raise exception 'FAIL: Client A did not see exactly its own subscription.';
  end if;
  insert into phase4_test_results values ('Client A sees only its own subscription', true);

  begin
    perform hourly_rate_usd from public.client_subscriptions;
  exception when insufficient_privilege then
    blocked := true;
  end;
  if not blocked then
    raise exception 'FAIL: Client A can read a subscription rate snapshot.';
  end if;
  insert into phase4_test_results values ('Client A cannot read subscription rate snapshots', true);

  blocked := false;
  begin
    perform hourly_rate_usd from public.services;
  exception when insufficient_privilege then
    blocked := true;
  end;
  if not blocked then
    raise exception 'FAIL: Client A can read the service catalogue rate.';
  end if;
  insert into phase4_test_results values ('Client A cannot read service catalogue rates', true);

  select count(id) into row_count from public.services;
  if row_count <> 1 then
    raise exception 'FAIL: Client A saw a service it is not subscribed to.';
  end if;

  select count(*) into row_count from public.admin_service_rate_cards();
  if row_count <> 0 then
    raise exception 'FAIL: Client A can read administrator service rate cards.';
  end if;
  select count(*) into row_count from public.admin_subscription_rate_cards();
  if row_count <> 0 then
    raise exception 'FAIL: Client A can read administrator subscription rate cards.';
  end if;
  insert into phase4_test_results values ('Client A cannot call administrator rate-card functions', true);

  select usage.hours_used
  into usage_hours
  from public.client_monthly_service_usage(current_date) as usage
  where usage.service_id = expected_service;
  if usage_hours <> 4.50 then
    raise exception 'FAIL: Client A monthly usage was not limited to its own time entry.';
  end if;
  insert into phase4_test_results values ('Client A sees only its aggregate monthly usage', true);

  select count(id) into row_count from public.time_entries;
  if row_count <> 0 then
    raise exception 'FAIL: Client A can read raw time-entry rows.';
  end if;
  insert into phase4_test_results values ('Client A cannot read raw time entries', true);

  select count(id) into row_count
  from public.projects
  where id = expected_project;
  if row_count <> 1 then
    raise exception 'FAIL: Client A cannot read its own project.';
  end if;
  select count(id) into row_count from public.projects;
  if row_count <> 1 then
    raise exception 'FAIL: Client A can read another company project.';
  end if;
  insert into phase4_test_results values ('Client A sees only its own project', true);

  select count(id) into row_count from public.tasks;
  if row_count <> 1 then
    raise exception 'FAIL: Client A can read an internal or another client task.';
  end if;
  select count(id) into row_count from public.tasks where id = expected_task;
  if row_count <> 1 then
    raise exception 'FAIL: Client A cannot read its client-visible task.';
  end if;
  insert into phase4_test_results values ('Client A sees only client-visible tasks for its project', true);

  select count(id) into row_count
  from public.work_requests
  where id = expected_request;
  if row_count <> 1 then
    raise exception 'FAIL: Client A cannot read its own work request.';
  end if;
  select count(id) into row_count from public.work_requests;
  if row_count <> 1 then
    raise exception 'FAIL: Client A can read another company''s work request.';
  end if;
  insert into phase4_test_results values ('Client A sees only its own work requests', true);

  begin
    insert into public.work_requests (client_id, submitted_by, title, description)
    select client_b_id, client_a_id, '[TEST] Forged request', 'Must be rejected'
    from phase4_fixture_ids;
  exception when insufficient_privilege then
    blocked := true;
  end;
  if not blocked then
    raise exception 'FAIL: Client A can submit a request for Client B.';
  end if;
  insert into phase4_test_results values ('Client A cannot submit a request for Client B', true);

  insert into public.work_requests (client_id, submitted_by, title, description)
  select client_a_id, client_a_id, '[TEST] Own request', 'Allowed synthetic request'
  from phase4_fixture_ids;
  insert into phase4_test_results values ('Client A can submit its own work request', true);

  select count(*) into row_count
  from public.list_project_staff((select client_a_id from phase4_fixture_ids));
  if row_count <> 0 then
    raise exception 'FAIL: Client A can enumerate assigned project staff.';
  end if;
  insert into phase4_test_results values ('Clients cannot enumerate project staff', true);

  blocked := false;
  begin
    perform public.convert_work_request_to_project(expected_request);
  exception when raise_exception then
    blocked := true;
  end;
  if not blocked then
    raise exception 'FAIL: Client A can convert a work request into a project.';
  end if;
  insert into phase4_test_results values ('Clients cannot convert work requests', true);

  update public.work_requests
  set status = 'declined'
  where id = expected_request;
  get diagnostics affected_rows = row_count;
  if affected_rows <> 0 then
    raise exception 'FAIL: Client A can change staff-controlled work-request status.';
  end if;
  insert into phase4_test_results values ('Client A cannot change work-request status', true);
end;
$client_a_checks$;

select set_config('request.jwt.claim.sub', invited_client_id::text, true)
from phase4_fixture_ids;
do $invited_client_checks$
declare
  row_count integer;
begin
  select count(id) into row_count from public.client_subscriptions;
  if row_count <> 0 then
    raise exception 'FAIL: An invited client can read subscriptions.';
  end if;
  select count(id) into row_count from public.projects;
  if row_count <> 0 then
    raise exception 'FAIL: An invited client can read projects.';
  end if;
  select count(id) into row_count from public.work_requests;
  if row_count <> 0 then
    raise exception 'FAIL: An invited client can read work requests.';
  end if;
  insert into phase4_test_results values ('Invited client sees no Phase 4 rows', true);
end;
$invited_client_checks$;

select set_config('request.jwt.claim.sub', suspended_client_id::text, true)
from phase4_fixture_ids;
do $suspended_client_checks$
declare
  row_count integer;
begin
  select count(id) into row_count from public.client_subscriptions;
  if row_count <> 0 then
    raise exception 'FAIL: A suspended client can read subscriptions.';
  end if;
  select count(id) into row_count from public.projects;
  if row_count <> 0 then
    raise exception 'FAIL: A suspended client can read projects.';
  end if;
  select count(id) into row_count from public.work_requests;
  if row_count <> 0 then
    raise exception 'FAIL: A suspended client can read work requests.';
  end if;
  insert into phase4_test_results values ('Suspended client sees no Phase 4 rows', true);
end;
$suspended_client_checks$;

select set_config('request.jwt.claim.sub', employee_a_id::text, true)
from phase4_fixture_ids;
do $employee_a_checks$
declare
  row_count integer;
  fixture record;
  blocked boolean := false;
begin
  select * into fixture from phase4_fixture_ids;

  select count(id) into row_count from public.projects;
  if row_count <> 1 then
    raise exception 'FAIL: Employee A can read a project outside its assigned client.';
  end if;
  select count(id) into row_count from public.tasks;
  if row_count <> 2 then
    raise exception 'FAIL: Employee A can see work tasks not assigned to it.';
  end if;
  select count(id) into row_count from public.client_subscriptions;
  if row_count <> 1 then
    raise exception 'FAIL: Employee A cannot read its assigned client subscription.';
  end if;
  select count(id) into row_count from public.services;
  if row_count <> 1
    or not exists (
      select 1
      from public.services
      where id = fixture.service_a_id
    )
    or exists (
      select 1
      from public.services
      where id = fixture.service_b_id
    ) then
    raise exception
      'FAIL: Employee A did not see only services tied to its assigned client.';
  end if;
  blocked := false;
  begin
    perform hourly_rate_usd from public.client_subscriptions;
  exception when insufficient_privilege then
    blocked := true;
  end;
  if not blocked then
    raise exception 'FAIL: Employee A can read a client subscription rate.';
  end if;
  insert into phase4_test_results values ('Employee A sees assigned client project and tasks only', true);

  insert into public.time_entries (
    employee_id, client_id, subscription_id, project_id, task_id,
    work_date, hours, description
  ) values (
    fixture.employee_a_id, fixture.client_a_id, fixture.subscription_a_id,
    fixture.project_a_id, fixture.visible_task_a_id, current_date, 1.25,
    'Synthetic local entry'
  );
  insert into phase4_test_results values ('Employee A can enter own assigned work time', true);

  begin
    insert into public.time_entries (
      employee_id, client_id, subscription_id, project_id, task_id,
      work_date, hours, description
    ) values (
      fixture.employee_b_id, fixture.client_b_id, fixture.subscription_b_id,
      fixture.project_b_id, fixture.visible_task_b_id, current_date, 1.25,
      'Must be rejected'
    );
  exception when insufficient_privilege then
    blocked := true;
  end;
  if not blocked then
    raise exception 'FAIL: Employee A can log time for Employee B or Client B.';
  end if;
  insert into phase4_test_results values ('Employee A cannot log another employee or client time', true);
end;
$employee_a_checks$;

select set_config('request.jwt.claim.sub', unassigned_employee_id::text, true)
from phase4_fixture_ids;
do $unassigned_employee_checks$
declare
  row_count integer;
begin
  select count(id) into row_count from public.services;
  if row_count <> 0 then
    raise exception 'FAIL: Unassigned employee saw the services catalogue.';
  end if;
  insert into phase4_test_results
  values ('Catalogue visibility is limited to admins and assigned clients', true);
end;
$unassigned_employee_checks$;

select set_config('request.jwt.claim.sub', manager_a_id::text, true)
from phase4_fixture_ids;
do $manager_checks$
declare
  fixture record;
  affected_rows integer;
  blocked boolean := false;
  staff_count integer;
  converted_project_id uuid;
  retried_project_id uuid;
  converted_request_status text;
  linked_project_id uuid;
begin
  select * into fixture from phase4_fixture_ids;

  if not public.can_manage_project(fixture.project_a_id)
    or public.can_manage_project(fixture.project_b_id) then
    raise exception 'FAIL: Manager project access is not scoped to its assigned client.';
  end if;
  select count(*) into staff_count
  from public.list_project_staff(fixture.client_a_id);
  if staff_count <> 2 then
    raise exception 'FAIL: The manager staff lookup omitted or exposed assigned profiles.';
  end if;
  select count(*) into staff_count
  from public.list_project_staff(fixture.client_b_id);
  if staff_count <> 0 then
    raise exception 'FAIL: The manager staff lookup exposed another client''s profiles.';
  end if;
  insert into phase4_test_results values (
    'Manager staff lookup is limited to assigned client profiles',
    true
  );

  select count(*) into affected_rows from public.admin_subscription_rate_cards();
  if affected_rows <> 0 then
    raise exception 'FAIL: A manager can read administrator subscription rate cards.';
  end if;
  begin
    update public.client_subscriptions
    set hourly_rate_usd = 99
    where id = fixture.subscription_a_id;
  exception when raise_exception then
    blocked := true;
  end;
  if not blocked then
    raise exception 'FAIL: A manager can change a subscription rate snapshot.';
  end if;

  update public.work_requests
  set status = 'reviewing'
  where id = fixture.request_a_id;
  get diagnostics affected_rows = row_count;
  if affected_rows <> 1 then
    raise exception 'FAIL: Assigned manager cannot update its client''s request.';
  end if;
  insert into phase4_test_results values ('Manager can manage assigned work but not rate snapshots', true);

  update public.work_requests
  set status = 'accepted'
  where id = fixture.request_a_id;
  select public.convert_work_request_to_project(fixture.request_a_id)
  into converted_project_id;
  select public.convert_work_request_to_project(fixture.request_a_id)
  into retried_project_id;
  select request.status, request.converted_project_id
  into converted_request_status, linked_project_id
  from public.work_requests as request
  where request.id = fixture.request_a_id;

  if converted_project_id is null
    or converted_project_id <> retried_project_id
    or converted_project_id <> linked_project_id
    or converted_request_status <> 'converted'
    or not exists (
      select 1
      from public.projects
      where id = converted_project_id
        and client_id = fixture.client_a_id
        and name = '[TEST] Request A'
        and status = 'planned'
    ) then
    raise exception 'FAIL: Request conversion was not atomic and idempotent.';
  end if;
  blocked := false;
  begin
    update public.work_requests
    set converted_project_id = fixture.project_b_id
    where id = fixture.request_a_id;
  exception when insufficient_privilege then
    blocked := true;
  end;
  if not blocked then
    raise exception 'FAIL: A manager can directly replace the converted project link.';
  end if;

  blocked := false;
  begin
    update public.work_requests
    set status = 'declined'
    where id = fixture.request_a_id;
  exception when raise_exception then
    blocked := true;
  end;
  if not blocked then
    raise exception 'FAIL: A manager can change the status of a converted request.';
  end if;

  insert into phase4_test_results values (
    'Accepted work request converts atomically and idempotently',
    true
  );
  insert into phase4_test_results values (
    'Converted request links and status cannot be changed directly',
    true
  );
end;
$manager_checks$;

select set_config('request.jwt.claim.sub', admin_id::text, true)
from phase4_fixture_ids;
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);
do $admin_rate_checks$
declare
  row_count integer;
begin
  select count(*) into row_count from public.admin_service_rate_cards();
  if row_count <> 2 then
    raise exception 'FAIL: AAL2 administrator cannot access service rate cards.';
  end if;

  select count(*) into row_count from public.admin_subscription_rate_cards();
  if row_count <> 2 then
    raise exception 'FAIL: AAL2 administrator cannot access subscription rate snapshots.';
  end if;
  select count(*) into row_count
  from public.admin_subscription_rate_cards() as rate_card
  where rate_card.monthly_cost_usd = rate_card.hours_per_month * rate_card.hourly_rate_usd;
  if row_count <> 2 then
    raise exception 'FAIL: Subscription monthly costs were not calculated from snapshot rates.';
  end if;
  insert into phase4_test_results values ('AAL2 administrator can read rate cards', true);
end;
$admin_rate_checks$;

reset role;

select test_name, passed
from phase4_test_results
order by test_name;

rollback;
```

### Read-only verification query

```sql
SELECT count(*) AS remaining_phase4_test_profiles
FROM public.profiles
WHERE email LIKE 'phase4-rollback-%@example.invalid';
```

**Exact expected result:** `npm run test:phase4:local` reports 27/27 assertions passed, zero synthetic fixtures after rollback, and RLS enabled on all seven Phase 4 tables. This validates the checked-in migrations in an isolated local database only; it does not verify migration state or settings in a hosted project. Do not execute this file in hosted SQL Editor.

**If it fails:** Stop and keep the flag off. Save the full error and query result for your reviewer. Do not rerun an already-successful migration, drop existing objects, or attempt manual cleanup. A preflight failure may mean the schema already has part or all of the migration; have the reviewer compare migration history before choosing a safe next step. For a rollback test error, use a fresh SQL Editor query to check whether the transaction was rolled back; never delete business rows to clean up a test.

**Historical flag guidance (superseded):** The local-only test and hosted structural checks passed on 2026-12-09. Authenticated hosted workflows remain unverified.

## Final owner actions

1. Keep `FINANCE_SOFT_DELETE_ENABLED` off. `PHASE4_ENABLED=true` is local-only by owner approval; `.env.example` and deployment flags remain off. `PROFILES_ENABLED=true` is local-only by owner request; do not copy it to a deployment until separately approved.
2. Finance S1: review the ten finance test rows and verification queries before considering profiles.
3. Run profile SQL only after finance results are settled; complete all four profile migrations in order and verify the nine profile test rows.
4. For Phase 4, do not rerun the hosted migrations or the local test as a substitute for workflow validation. First confirm the refreshed local dashboard shows Phase 4 and then test authenticated staff/client workflows; no credentials should be shared in chat.
5. Do not enable a deployment flag until separately approved. Keep these flags server-side; never use a public `NEXT_PUBLIC_*` variable.
