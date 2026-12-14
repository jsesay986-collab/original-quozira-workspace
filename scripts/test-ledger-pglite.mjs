import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const migrationPaths = [
  "supabase/migrations/20261207000100_foundation.sql",
  "supabase/migrations/20261207000200_require_mfa_for_admin_access.sql",
  "supabase/migrations/20261207110000_phase3_client_schema.sql",
  "supabase/migrations/20261207110100_phase3_client_security.sql",
  "supabase/migrations/20261208011000_add_accountant_role.sql",
  "supabase/migrations/20261208013500_phase3b_finance_access.sql",
  "supabase/migrations/20261208020500_phase3b_finance_records.sql",
  "supabase/migrations/20261208030000_phase3b_finance_records_repair.sql",
  "supabase/migrations/20261208223000_finance_access_accountants_only.sql",
  "supabase/migrations/20261210060000_finance_access_level_enforcement.sql",
  "supabase/migrations/20261210040000_phase7_quotations_invoices.sql",
  "supabase/migrations/20261214030000_bank_accounts_ar_aging.sql",
  "supabase/migrations/20261215000000_bank_import_batches.sql",
  "supabase/migrations/20261216000000_ledger_core.sql",
];
const testPath = path.join(
  root,
  "supabase",
  "tests",
  "ledger_core_local.sql",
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
    returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid; $$;
    create function auth.jwt()
    returns jsonb language sql stable
    as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb); $$;
    grant usage on schema auth to authenticated;
    grant usage on schema storage to anon, authenticated, service_role;
    grant execute on function auth.uid() to authenticated;
    grant execute on function auth.jwt() to authenticated;
  `);

  for (const migrationPath of migrationPaths) {
    await db.exec(await readFile(path.join(root, migrationPath), "utf8"));
  }

  await db.query("select set_config('ledger.local_only_test', 'on', false)");
  const results = await db.exec(await readFile(testPath, "utf8"));
  const assertions = results
    .flatMap((result) => result.rows ?? [])
    .filter(
      (row) =>
        typeof row.test_name === "string" &&
        typeof row.passed === "boolean",
    );

  console.table(assertions);
  const failed = assertions.filter((row) => !row.passed);
  if (failed.length > 0) {
    throw new Error(
      `Ledger assertions failed: ${failed.map((row) => row.test_name).join(", ")}`,
    );
  }

  console.log(`Ledger assertions: ${assertions.length} passed.`);
} finally {
  await db.close();
}
