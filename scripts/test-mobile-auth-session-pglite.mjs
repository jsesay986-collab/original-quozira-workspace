import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const migration = await readFile(
  path.join(
    root,
    "supabase",
    "migrations",
    "20261222000000_mobile_auth_sessions.sql",
  ),
  "utf8",
);
const db = new PGlite();

try {
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin;
    create schema auth;
    create function auth.uid()
    returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid; $$;
    create function auth.jwt()
    returns jsonb language sql stable
    as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb); $$;
    grant usage on schema auth to authenticated;
    grant execute on function auth.uid() to authenticated;
    grant execute on function auth.jwt() to authenticated;
    create table public.profiles (
      id uuid primary key,
      status text not null
    );
    insert into public.profiles (id, status) values
      ('10000000-0000-0000-0000-000000000001', 'active'),
      ('10000000-0000-0000-0000-000000000002', 'active');
  `);
  await db.exec(migration);

  await db.exec(`
    set role authenticated;
    select set_config(
      'request.jwt.claim.sub',
      '10000000-0000-0000-0000-000000000001',
      false
    );
    select set_config(
      'request.jwt.claims',
      '{"sub":"10000000-0000-0000-0000-000000000001","session_id":"20000000-0000-0000-0000-000000000001"}',
      false
    );
  `);
  assert.equal(
    (await db.query("select public.register_mobile_auth_session() as result"))
      .rows[0].result,
    true,
  );
  assert.equal(
    (await db.query("select public.is_mobile_auth_session_valid() as result"))
      .rows[0].result,
    true,
  );
  await db.exec(`
    select set_config(
      'request.jwt.claim.sub',
      '10000000-0000-0000-0000-000000000002',
      false
    );
  `);
  assert.equal(
    (await db.query("select public.is_mobile_auth_session_valid() as result"))
      .rows[0].result,
    false,
  );
  await db.exec(`
    select set_config(
      'request.jwt.claim.sub',
      '10000000-0000-0000-0000-000000000001',
      false
    );
  `);
  assert.equal(
    (await db.query("select public.consume_mobile_pin_login_bypass() as result"))
      .rows[0].result,
    true,
  );
  assert.equal(
    (await db.query("select public.consume_mobile_pin_login_bypass() as result"))
      .rows[0].result,
    false,
  );
  await assert.rejects(
    db.query("select * from public.mobile_auth_sessions"),
    /permission denied/,
  );

  await db.exec(`
    reset role;
    update public.mobile_auth_sessions
       set authenticated_at = now() - interval '15 days'
     where session_id = '20000000-0000-0000-0000-000000000001';
    set role authenticated;
  `);
  assert.equal(
    (await db.query("select public.is_mobile_auth_session_valid() as result"))
      .rows[0].result,
    false,
  );
  assert.equal(
    (await db.query("select public.register_mobile_auth_session() as result"))
      .rows[0].result,
    false,
  );
  assert.equal(
    (await db.query("select public.is_mobile_auth_session_valid() as result"))
      .rows[0].result,
    false,
  );

  await db.exec(`
    select set_config(
      'request.jwt.claim.sub',
      '10000000-0000-0000-0000-000000000002',
      false
    );
  `);
  assert.equal(
    (await db.query("select public.is_mobile_auth_session_valid() as result"))
      .rows[0].result,
    false,
  );
  await db.exec(`
    select set_config(
      'request.jwt.claims',
      '{"sub":"10000000-0000-0000-0000-000000000002","session_id":"20000000-0000-0000-0000-000000000002"}',
      false
    );
  `);
  assert.equal(
    (await db.query("select public.register_mobile_auth_session() as result"))
      .rows[0].result,
    true,
  );
  assert.equal(
    (await db.query("select public.is_mobile_auth_session_valid() as result"))
      .rows[0].result,
    true,
  );

  console.log("Mobile auth session assertions: 12 passed.");
} finally {
  await db.close();
}
