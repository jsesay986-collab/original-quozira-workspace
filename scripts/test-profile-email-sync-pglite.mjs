import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const migrationPath =
  "supabase/migrations/20261221000000_sync_profile_email_after_auth_change.sql";
const db = new PGlite();

try {
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin;
    create schema auth;
    create table auth.users (
      id uuid primary key,
      email text
    );
    create table public.profiles (
      id uuid primary key,
      email text not null
    );
    create unique index profiles_email_lower_uidx
      on public.profiles (lower(email));
  `);
  await db.exec(await readFile(path.join(root, migrationPath), "utf8"));

  const profileId = "5cc1af92-ee42-4195-bfbd-c80e3f66b7eb";
  await db.query(
    "insert into auth.users (id, email) values ($1, $2)",
    [profileId, "james@quozira.com"],
  );
  await db.query(
    "insert into public.profiles (id, email) values ($1, $2)",
    [profileId, "james@quozira.com"],
  );

  await db.query("update auth.users set email = $1 where id = $2", [
    "james.sesay@quozira.com",
    profileId,
  ]);
  const { rows } = await db.query(
    "select email from public.profiles where id = $1",
    [profileId],
  );
  assert.equal(rows[0]?.email, "james.sesay@quozira.com");

  await db.query(
    "insert into auth.users (id, email) values ($1, $2)",
    ["1cc1af92-ee42-4195-bfbd-c80e3f66b7eb", "other@example.com"],
  );
  await db.query("update auth.users set email = $1 where id = $2", [
    "other.new@example.com",
    "1cc1af92-ee42-4195-bfbd-c80e3f66b7eb",
  ]);

  await db.query(
    "insert into auth.users (id, email) values ($1, $2)",
    ["2cc1af92-ee42-4195-bfbd-c80e3f66b7eb", "conflict@example.com"],
  );
  await db.query(
    "insert into public.profiles (id, email) values ($1, $2)",
    ["2cc1af92-ee42-4195-bfbd-c80e3f66b7eb", "conflict@example.com"],
  );
  await db.query(
    "insert into auth.users (id, email) values ($1, $2)",
    ["3cc1af92-ee42-4195-bfbd-c80e3f66b7eb", "auth-reserved@example.com"],
  );
  await db.query(
    "insert into public.profiles (id, email) values ($1, $2)",
    ["3cc1af92-ee42-4195-bfbd-c80e3f66b7eb", "reserved@example.com"],
  );
  await assert.rejects(
    db.query("update auth.users set email = $1 where id = $2", [
      "reserved@example.com",
      "2cc1af92-ee42-4195-bfbd-c80e3f66b7eb",
    ]),
  );
  const { rows: unchangedRows } = await db.query(
    "select email from auth.users where id = $1",
    ["2cc1af92-ee42-4195-bfbd-c80e3f66b7eb"],
  );
  assert.equal(unchangedRows[0]?.email, "conflict@example.com");
  const { rows: unchangedProfileRows } = await db.query(
    "select email from public.profiles where id = $1",
    ["2cc1af92-ee42-4195-bfbd-c80e3f66b7eb"],
  );
  assert.equal(unchangedProfileRows[0]?.email, "conflict@example.com");

  console.log("Profile email sync assertions: 3 passed.");
} finally {
  await db.close();
}
