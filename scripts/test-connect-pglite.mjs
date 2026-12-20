import assert from "node:assert/strict";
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
  "supabase/migrations/20261223000000_quozira_connect_core.sql",
  "supabase/migrations/20261224000000_connect_widget_admin_grants.sql",
  "supabase/migrations/20261224000100_connect_widget_active_insert_grant.sql",
  "supabase/migrations/20261224000200_connect_workspace_member_admin_grants.sql",
  "supabase/migrations/20261224000300_connect_admin_conversation_assignment.sql",
];
const testPath = path.join(
  root,
  "supabase",
  "tests",
  "connect_tenant_security_local.sql",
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

  await db.query("select set_config('connect_core.local_only_test', 'on', false)");
  const results = await db.exec(await readFile(testPath, "utf8"));
  const assertions = results
    .flatMap((result) => result.rows ?? [])
    .filter(
      (row) =>
        typeof row.test_name === "string" &&
        typeof row.passed === "boolean",
    );

  assert.equal(assertions.length, 15, "Expected fifteen Connect security assertions");
  assert.ok(
    assertions.every((row) => row.passed),
    `Connect assertions failed: ${JSON.stringify(assertions)}`,
  );
  console.table(assertions);
  console.log(`Connect assertions: ${assertions.length}/15 passed.`);
} finally {
  await db.close();
}
