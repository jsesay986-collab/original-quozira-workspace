import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const migrationPaths = [
  "supabase/migrations/20261207000100_foundation.sql",
  "supabase/migrations/20261207000200_require_mfa_for_admin_access.sql",
  "supabase/migrations/20261208011000_add_accountant_role.sql",
  "supabase/migrations/20261208013500_phase3b_finance_access.sql",
  "supabase/migrations/20261207110000_phase3_client_schema.sql",
  "supabase/migrations/20261207110100_phase3_client_security.sql",
  "supabase/migrations/20261208230000_profiles_self_service_and_access.sql",
  "supabase/migrations/20261208020500_phase3b_finance_records.sql",
  "supabase/migrations/20261207233000_phase4_services_work.sql",
  "supabase/migrations/20261209090200_phase4_service_catalogue_visibility.sql",
  "supabase/migrations/20261209230000_phase5_support_tickets.sql",
  "supabase/migrations/20261210030000_phase6_notifications.sql",
  "supabase/migrations/20261210040000_phase7_quotations_invoices.sql",
  "supabase/migrations/20261210050000_phase8_documents_reports.sql",
  "supabase/migrations/20261210060000_finance_access_level_enforcement.sql",
  "supabase/migrations/20261211080000_invoice_client_visibility_and_claims.sql",
  "supabase/migrations/20261212090000_staff_attendance_service_packages.sql",
  "supabase/migrations/20261212100000_live_client_service_usage.sql",
  "supabase/migrations/20261212110000_invoice_claim_attachments.sql",
  "supabase/migrations/20261212120000_atomic_invoice_payment_claim_review.sql",
  "supabase/migrations/20261212130000_auth_action_rate_limits.sql",
  "supabase/migrations/20261212140000_redact_audit_payloads.sql",
  "supabase/migrations/20261212150000_staff_project_scope_hardening.sql",
  "supabase/migrations/20261212160000_keep_staff_contact_private.sql",
  "supabase/migrations/20261212170000_document_notifications.sql",
];
const testPath = path.join(
  root,
  "supabase",
  "tests",
  "staff_work_tracking_schema_local.sql",
);
const db = new PGlite();

try {
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin;
    create schema auth;
    create schema storage;
    create table auth.users (
      id uuid primary key,
      aud text,
      role text,
      email text unique,
      email_confirmed_at timestamptz
    );
    create table storage.buckets (
      id text primary key,
      name text not null,
      public boolean not null default false,
      file_size_limit bigint,
      allowed_mime_types text[]
    );
    create table storage.objects (
      id uuid primary key default gen_random_uuid(),
      bucket_id text,
      name text
    );
    alter table storage.objects enable row level security;
    create function auth.uid()
    returns uuid
    language sql
    stable
    as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;
    create function auth.jwt()
    returns jsonb
    language sql
    stable
    as $$
      select coalesce(
        nullif(current_setting('request.jwt.claims', true), '')::jsonb,
        '{}'::jsonb
      );
    $$;
    grant usage on schema auth to authenticated;
    grant execute on function auth.uid() to authenticated;
    grant execute on function auth.jwt() to authenticated;
  `);

  for (const migrationPath of migrationPaths) {
    await db.exec(await readFile(path.join(root, migrationPath), "utf8"));
  }

  const results = await db.exec(await readFile(testPath, "utf8"));
  const assertions = results
    .flatMap((result) => result.rows ?? [])
    .filter(
      (row) =>
        typeof row.test_name === "string" &&
        typeof row.passed === "boolean",
    );

  if (assertions.length !== 28 || assertions.some((row) => !row.passed)) {
    throw new Error(
      `Expected 28 passing staff work-tracking assertions; received ${assertions.length}.`,
    );
  }

  console.table(assertions);
  console.log(`Staff work-tracking assertions: ${assertions.length}/28 passed.`);
} finally {
  await db.close();
}
