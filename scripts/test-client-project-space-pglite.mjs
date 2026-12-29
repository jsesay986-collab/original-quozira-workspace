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
  "supabase/migrations/20261207233000_phase4_services_work.sql",
  "supabase/migrations/20261228000000_client_project_space.sql",
];
const testPath = path.join(
  root,
  "supabase",
  "tests",
  "client_project_space_security_local.sql",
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
    alter table storage.objects enable row level security;
    grant usage on schema auth to authenticated;
    grant execute on function auth.uid() to authenticated;
    grant execute on function auth.jwt() to authenticated;
  `);

  for (const migrationPath of migrationPaths) {
    await db.exec(await readFile(path.join(root, migrationPath), "utf8"));
  }

  const results = await db.exec(await readFile(testPath, "utf8"));
  const rows = results.flatMap((result) => result.rows ?? []);
  const assertions = rows.filter(
    (row) => typeof row.test_name === "string" && typeof row.passed === "boolean",
  );
  const expectedAssertions = 28;

  console.table(assertions);
  if (
    assertions.length !== expectedAssertions ||
    assertions.some((row) => !row.passed)
  ) {
    throw new Error(
      `Expected ${expectedAssertions} passing project space assertions; received ${assertions.length}.`,
    );
  }

  const cleanup = await db.query(`
    select
      (select count(*) from public.projects where name = '[TEST] Client Project Space')::integer as projects,
      (select count(*) from public.project_space_codes where code_hash = repeat('a', 64))::integer as codes,
      (select count(*) from public.project_space_sessions where token_hash = repeat('b', 64))::integer as sessions
  `);
  if (Object.values(cleanup.rows[0]).some((count) => count !== 0)) {
    throw new Error(
      `Rollback left project space fixtures behind: ${JSON.stringify(cleanup.rows[0])}`,
    );
  }

  console.log(`Project space security assertions: ${assertions.length}/${expectedAssertions} passed.`);
} finally {
  await db.close();
}
