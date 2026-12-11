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
  "supabase/migrations/20261209090200_phase4_service_catalogue_visibility.sql",
];
const testPath = path.join(root, "supabase", "tests", "phase4_security_local.sql");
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
    "select set_config('phase4.local_only_test', 'on', false)",
  );
  const testSql = await readFile(testPath, "utf8");
  const results = await db.exec(testSql);
  const assertions = results.flatMap((result) => result.rows ?? []).filter(
    (row) => typeof row.test_name === "string" && typeof row.passed === "boolean",
  );

  if (assertions.length !== 27 || assertions.some((row) => !row.passed)) {
    throw new Error(
      `Expected 27 passing Phase 4 assertions; received ${assertions.length}.`,
    );
  }

  const cleanupResult = await db.query(`
    select
      (select count(*) from auth.users
        where email like 'phase4-rollback-%@example.invalid')::integer as users,
      (select count(*) from public.clients
        where company_name like '[PHASE 4 ROLLBACK TEST]%')::integer as clients,
      (select count(*) from public.services
        where name like '[TEST]%')::integer as services,
      (select count(*) from public.projects
        where name like '[TEST]%')::integer as projects,
      (select count(*) from public.tasks
        where title like '[TEST]%')::integer as tasks,
      (select count(*) from public.work_requests
        where title like '[TEST]%')::integer as work_requests
  `);
  const cleanupCounts = cleanupResult.rows[0];
  if (Object.values(cleanupCounts).some((count) => count !== 0)) {
    throw new Error(`Rollback left synthetic fixtures behind: ${JSON.stringify(cleanupCounts)}`);
  }

  const rlsResult = await db.query(`
    select count(*)::integer as enabled_count
    from pg_catalog.pg_class as relation
    join pg_catalog.pg_namespace as namespace
      on namespace.oid = relation.relnamespace
    where namespace.nspname = 'public'
      and relation.relname in (
        'services',
        'client_subscriptions',
        'projects',
        'project_members',
        'tasks',
        'time_entries',
        'work_requests'
      )
      and relation.relrowsecurity
  `);
  const rlsEnabledCount = rlsResult.rows[0].enabled_count;
  if (rlsEnabledCount !== 7) {
    throw new Error(`Expected RLS on 7 Phase 4 tables; found ${rlsEnabledCount}.`);
  }

  console.table(assertions);
  console.log(`Phase 4 assertions: ${assertions.length}/27 passed.`);
  console.log(`Synthetic fixture cleanup: ${JSON.stringify(cleanupCounts)}.`);
  console.log(`Phase 4 tables with RLS enabled: ${rlsEnabledCount}/7.`);
} finally {
  await db.close();
}
