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
  "supabase/migrations/20261207233000_phase4_services_work.sql",
  "supabase/migrations/20261209230000_phase5_support_tickets.sql",
  "supabase/migrations/20261210030000_phase6_notifications.sql",
  "supabase/migrations/20261210080000_staff_smtp_mailboxes.sql",
];
const testPath = path.join(
  root,
  "supabase",
  "tests",
  "phase6_notifications_security_local.sql",
);
const db = new PGlite();

try {
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin;
    create schema auth;
    create table auth.users (
      id uuid primary key,
      aud text,
      role text,
      email text unique,
      email_confirmed_at timestamptz
    );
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
    const sql = await readFile(path.join(root, migrationPath), "utf8");
    await db.exec(sql);
  }

  await db.query(
    "select set_config('phase6.local_only_test', 'on', false)",
  );
  const testSql = await readFile(testPath, "utf8");
  const results = await db.exec(testSql);
  const assertions = results
    .flatMap((result) => result.rows ?? [])
    .filter(
      (row) =>
        typeof row.test_name === "string" &&
        typeof row.passed === "boolean",
    );

  if (assertions.length !== 13 || assertions.some((row) => !row.passed)) {
    throw new Error(
      `Expected 13 passing Phase 6 assertions; received ${assertions.length}.`,
    );
  }

  console.table(assertions);
  console.log(`Phase 6 assertions: ${assertions.length}/13 passed.`);
} finally {
  await db.close();
}
