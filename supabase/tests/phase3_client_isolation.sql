-- Manual Phase 3 RLS test for the Supabase SQL Editor.
-- All fixtures, JWT claims, and test results are inside this transaction.
-- This is a test script, not a migration. Run the entire script in one go.
BEGIN;
SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;

DO $preflight$
DECLARE
  v_rls_count integer;
BEGIN
  SELECT count(*)
  INTO v_rls_count
  FROM pg_catalog.pg_class AS relation
  WHERE relation.oid IN (
    'public.clients'::regclass,
    'public.client_staff_details'::regclass,
    'public.client_users'::regclass,
    'public.staff_assignments'::regclass
  )
    AND relation.relrowsecurity;

  IF v_rls_count <> 4 THEN
    RAISE EXCEPTION
      'Phase 3 test stopped: expected RLS enabled on all four Phase 3 tables.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles AS profile
    WHERE profile.role IN (
      'super_admin'::public.app_role,
      'admin'::public.app_role
    )
      AND profile.status = 'active'::public.profile_status
  ) THEN
    RAISE EXCEPTION
      'Phase 3 test stopped: an active administrator is needed to create test staff assignments.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_trigger AS trigger_info
    WHERE trigger_info.tgrelid = 'auth.users'::regclass
      AND NOT trigger_info.tgisinternal
  ) THEN
    RAISE EXCEPTION
      'Phase 3 test stopped: auth.users has a custom trigger. Review it before inserting temporary Auth users.';
  END IF;
END;
$preflight$;

DROP TABLE IF EXISTS pg_temp.phase3_fixture_ids;
DROP TABLE IF EXISTS pg_temp.phase3_test_results;

CREATE TEMP TABLE phase3_fixture_ids (
  client_a_id uuid NOT NULL,
  client_b_id uuid NOT NULL,
  client_a_user_id uuid NOT NULL,
  client_b_user_id uuid NOT NULL,
  unassigned_employee_id uuid NOT NULL,
  assigned_employee_a_id uuid NOT NULL,
  assigned_employee_b_id uuid NOT NULL,
  assigned_manager_a_id uuid NOT NULL,
  unassigned_manager_id uuid NOT NULL,
  account_manager_b_id uuid NOT NULL,
  test_admin_id uuid NOT NULL,
  client_a_membership_id uuid NOT NULL,
  client_b_membership_id uuid NOT NULL,
  assignment_a_id uuid NOT NULL,
  assignment_b_id uuid NOT NULL,
  assigned_by_id uuid NOT NULL,
  baseline_clients bigint NOT NULL,
  baseline_client_staff_details bigint NOT NULL,
  baseline_client_users bigint NOT NULL,
  baseline_staff_assignments bigint NOT NULL,
  audit_count_before bigint NOT NULL
) ON COMMIT DROP;

INSERT INTO pg_temp.phase3_fixture_ids (
  client_a_id,
  client_b_id,
  client_a_user_id,
  client_b_user_id,
  unassigned_employee_id,
  assigned_employee_a_id,
  assigned_employee_b_id,
  assigned_manager_a_id,
  unassigned_manager_id,
  account_manager_b_id,
  test_admin_id,
  client_a_membership_id,
  client_b_membership_id,
  assignment_a_id,
  assignment_b_id,
  assigned_by_id,
  baseline_clients,
  baseline_client_staff_details,
  baseline_client_users,
  baseline_staff_assignments,
  audit_count_before
)
SELECT
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  (
    SELECT profile.id
    FROM public.profiles AS profile
    WHERE profile.role IN (
      'super_admin'::public.app_role,
      'admin'::public.app_role
    )
      AND profile.status = 'active'::public.profile_status
    ORDER BY
      CASE
        WHEN profile.role = 'super_admin'::public.app_role THEN 0
        ELSE 1
      END
    LIMIT 1
  ),
  (SELECT count(*) FROM public.clients),
  (SELECT count(*) FROM public.client_staff_details),
  (SELECT count(*) FROM public.client_users),
  (SELECT count(*) FROM public.staff_assignments),
  (SELECT count(*) FROM public.audit_logs);

CREATE TEMP TABLE phase3_test_results (
  test_name text PRIMARY KEY,
  passed boolean NOT NULL,
  details text NOT NULL
) ON COMMIT DROP;

-- These Auth users have no password and no role in user metadata.
-- The test simulates their JWT claims below; it does not sign in or send email.
INSERT INTO auth.users (
  id,
  aud,
  role,
  email,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data
)
SELECT
  fixtures.client_a_user_id,
  'authenticated',
  'authenticated',
  'phase3-rollback-test-client-a-' || fixtures.client_a_user_id::text || '@example.invalid',
  now(),
  jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
  jsonb_build_object('full_name', 'Phase 3 rollback test Client A')
FROM pg_temp.phase3_fixture_ids AS fixtures
UNION ALL
SELECT
  fixtures.client_b_user_id,
  'authenticated',
  'authenticated',
  'phase3-rollback-test-client-b-' || fixtures.client_b_user_id::text || '@example.invalid',
  now(),
  jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
  jsonb_build_object('full_name', 'Phase 3 rollback test Client B')
FROM pg_temp.phase3_fixture_ids AS fixtures
UNION ALL
SELECT
  fixtures.unassigned_employee_id,
  'authenticated',
  'authenticated',
  'phase3-rollback-test-unassigned-' || fixtures.unassigned_employee_id::text || '@example.invalid',
  now(),
  jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
  jsonb_build_object('full_name', 'Phase 3 rollback test unassigned employee')
FROM pg_temp.phase3_fixture_ids AS fixtures
UNION ALL
SELECT
  fixtures.assigned_employee_a_id,
  'authenticated',
  'authenticated',
  'phase3-rollback-test-employee-a-' || fixtures.assigned_employee_a_id::text || '@example.invalid',
  now(),
  jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
  jsonb_build_object('full_name', 'Phase 3 rollback test employee assigned to A')
FROM pg_temp.phase3_fixture_ids AS fixtures
UNION ALL
SELECT
  fixtures.assigned_employee_b_id,
  'authenticated',
  'authenticated',
  'phase3-rollback-test-employee-b-' || fixtures.assigned_employee_b_id::text || '@example.invalid',
  now(),
  jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
  jsonb_build_object('full_name', 'Phase 3 rollback test employee assigned to B')
FROM pg_temp.phase3_fixture_ids AS fixtures
UNION ALL
SELECT
  fixtures.assigned_manager_a_id,
  'authenticated',
  'authenticated',
  'phase3-rollback-test-manager-a-' || fixtures.assigned_manager_a_id::text || '@example.invalid',
  now(),
  jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
  jsonb_build_object('full_name', 'Phase 3 rollback test manager assigned to A')
FROM pg_temp.phase3_fixture_ids AS fixtures
UNION ALL
SELECT
  fixtures.unassigned_manager_id,
  'authenticated',
  'authenticated',
  'phase3-rollback-test-manager-unassigned-' || fixtures.unassigned_manager_id::text || '@example.invalid',
  now(),
  jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
  jsonb_build_object('full_name', 'Phase 3 rollback test unassigned manager')
FROM pg_temp.phase3_fixture_ids AS fixtures
UNION ALL
SELECT
  fixtures.account_manager_b_id,
  'authenticated',
  'authenticated',
  'phase3-rollback-test-account-manager-b-' || fixtures.account_manager_b_id::text || '@example.invalid',
  now(),
  jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
  jsonb_build_object('full_name', 'Phase 3 rollback test account manager for B')
FROM pg_temp.phase3_fixture_ids AS fixtures
UNION ALL
SELECT
  fixtures.test_admin_id,
  'authenticated',
  'authenticated',
  'phase3-rollback-test-admin-' || fixtures.test_admin_id::text || '@example.invalid',
  now(),
  jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
  jsonb_build_object('full_name', 'Phase 3 rollback test admin')
FROM pg_temp.phase3_fixture_ids AS fixtures;

INSERT INTO public.profiles (id, email, full_name, role, status)
SELECT
  test_users.user_id,
  test_users.email,
  test_users.full_name,
  test_users.app_role,
  'active'::public.profile_status
FROM (
  SELECT
    fixtures.client_a_user_id AS user_id,
    'phase3-rollback-test-client-a-' || fixtures.client_a_user_id::text || '@example.invalid' AS email,
    'Phase 3 rollback test Client A' AS full_name,
    'client'::public.app_role AS app_role
  FROM pg_temp.phase3_fixture_ids AS fixtures
  UNION ALL
  SELECT
    fixtures.client_b_user_id,
    'phase3-rollback-test-client-b-' || fixtures.client_b_user_id::text || '@example.invalid',
    'Phase 3 rollback test Client B',
    'client'::public.app_role
  FROM pg_temp.phase3_fixture_ids AS fixtures
  UNION ALL
  SELECT
    fixtures.unassigned_employee_id,
    'phase3-rollback-test-unassigned-' || fixtures.unassigned_employee_id::text || '@example.invalid',
    'Phase 3 rollback test unassigned employee',
    'employee'::public.app_role
  FROM pg_temp.phase3_fixture_ids AS fixtures
  UNION ALL
  SELECT
    fixtures.assigned_employee_a_id,
    'phase3-rollback-test-employee-a-' || fixtures.assigned_employee_a_id::text || '@example.invalid',
    'Phase 3 rollback test employee assigned to A',
    'employee'::public.app_role
  FROM pg_temp.phase3_fixture_ids AS fixtures
  UNION ALL
  SELECT
    fixtures.assigned_employee_b_id,
    'phase3-rollback-test-employee-b-' || fixtures.assigned_employee_b_id::text || '@example.invalid',
    'Phase 3 rollback test employee assigned to B',
    'employee'::public.app_role
  FROM pg_temp.phase3_fixture_ids AS fixtures
  UNION ALL
  SELECT
    fixtures.assigned_manager_a_id,
    'phase3-rollback-test-manager-a-' || fixtures.assigned_manager_a_id::text || '@example.invalid',
    'Phase 3 rollback test manager assigned to A',
    'manager'::public.app_role
  FROM pg_temp.phase3_fixture_ids AS fixtures
  UNION ALL
  SELECT
    fixtures.unassigned_manager_id,
    'phase3-rollback-test-manager-unassigned-' || fixtures.unassigned_manager_id::text || '@example.invalid',
    'Phase 3 rollback test unassigned manager',
    'manager'::public.app_role
  FROM pg_temp.phase3_fixture_ids AS fixtures
  UNION ALL
  SELECT
    fixtures.account_manager_b_id,
    'phase3-rollback-test-account-manager-b-' || fixtures.account_manager_b_id::text || '@example.invalid',
    'Phase 3 rollback test account manager for B',
    'manager'::public.app_role
  FROM pg_temp.phase3_fixture_ids AS fixtures
  UNION ALL
  SELECT
    fixtures.test_admin_id,
    'phase3-rollback-test-admin-' || fixtures.test_admin_id::text || '@example.invalid',
    'Phase 3 rollback test admin',
    'admin'::public.app_role
  FROM pg_temp.phase3_fixture_ids AS fixtures
) AS test_users;

INSERT INTO public.clients (id, company_name)
SELECT fixtures.client_a_id, '[ROLLBACK TEST] Client A'
FROM pg_temp.phase3_fixture_ids AS fixtures
UNION ALL
SELECT fixtures.client_b_id, '[ROLLBACK TEST] Client B'
FROM pg_temp.phase3_fixture_ids AS fixtures;

-- Inserting clients creates their staff-only detail rows through the migration trigger.
INSERT INTO public.client_users (id, client_id, user_id, is_primary_contact)
SELECT
  fixtures.client_a_membership_id,
  fixtures.client_a_id,
  fixtures.client_a_user_id,
  true
FROM pg_temp.phase3_fixture_ids AS fixtures
UNION ALL
SELECT
  fixtures.client_b_membership_id,
  fixtures.client_b_id,
  fixtures.client_b_user_id,
  true
FROM pg_temp.phase3_fixture_ids AS fixtures;

INSERT INTO public.staff_assignments (
  id,
  employee_id,
  client_id,
  assignment_role,
  assigned_by
)
SELECT
  fixtures.assignment_a_id,
  fixtures.assigned_employee_a_id,
  fixtures.client_a_id,
  'employee',
  fixtures.assigned_by_id
FROM pg_temp.phase3_fixture_ids AS fixtures
UNION ALL
SELECT
  fixtures.assignment_b_id,
  fixtures.assigned_employee_b_id,
  fixtures.client_b_id,
  'employee',
  fixtures.assigned_by_id
FROM pg_temp.phase3_fixture_ids AS fixtures
UNION ALL
SELECT
  gen_random_uuid(),
  fixtures.assigned_manager_a_id,
  fixtures.client_a_id,
  'manager',
  fixtures.assigned_by_id
FROM pg_temp.phase3_fixture_ids AS fixtures;

UPDATE public.client_staff_details AS staff_details
SET account_manager_id = fixtures.account_manager_b_id
FROM pg_temp.phase3_fixture_ids AS fixtures
WHERE staff_details.client_id = fixtures.client_b_id;

DO $fixture_check$
DECLARE
  fixtures record;
BEGIN
  SELECT * INTO fixtures FROM pg_temp.phase3_fixture_ids;

  IF (SELECT count(*) FROM public.clients
      WHERE id IN (fixtures.client_a_id, fixtures.client_b_id)) <> 2
    OR (SELECT count(*) FROM public.client_staff_details
        WHERE client_id IN (fixtures.client_a_id, fixtures.client_b_id)) <> 2
    OR (SELECT count(*) FROM public.client_users
        WHERE id IN (fixtures.client_a_membership_id, fixtures.client_b_membership_id)) <> 2
    OR (SELECT count(*) FROM public.staff_assignments
        WHERE client_id IN (fixtures.client_a_id, fixtures.client_b_id)) <> 3
    OR (SELECT count(*) FROM public.client_staff_details
        WHERE client_id = fixtures.client_b_id
          AND account_manager_id = fixtures.account_manager_b_id) <> 1
  THEN
    RAISE EXCEPTION 'Phase 3 test stopped: one or more temporary fixtures were not created.';
  END IF;
END;
$fixture_check$;

DO $grant_temp_schema$
DECLARE
  v_temp_schema name;
BEGIN
  SELECT namespace.nspname
  INTO v_temp_schema
  FROM pg_catalog.pg_namespace AS namespace
  WHERE namespace.oid = pg_catalog.pg_my_temp_schema();

  EXECUTE pg_catalog.format(
    'GRANT USAGE ON SCHEMA %I TO authenticated',
    v_temp_schema
  );
END;
$grant_temp_schema$;
GRANT SELECT ON TABLE pg_temp.phase3_fixture_ids TO authenticated;
GRANT SELECT, INSERT ON TABLE pg_temp.phase3_test_results TO authenticated;

-- The JWT role claim is "authenticated". The Workspace role is read from profiles.
SET LOCAL ROLE authenticated;

DO $manager_admin_checks$
DECLARE
  fixtures record;
  v_total bigint;
  v_client_a bigint;
  v_client_b bigint;
  v_details bigint;
  v_memberships bigint;
  v_assignments bigint;
BEGIN
  SELECT * INTO STRICT fixtures FROM pg_temp.phase3_fixture_ids;

  PERFORM pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM pg_catalog.set_config('request.jwt.claim.sub', fixtures.assigned_manager_a_id::text, true);
  PERFORM pg_catalog.set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', fixtures.assigned_manager_a_id,
      'role', 'authenticated',
      'aal', 'aal1'
    )::text,
    true
  );

  SELECT
    count(*),
    count(*) FILTER (WHERE id = fixtures.client_a_id),
    count(*) FILTER (WHERE id = fixtures.client_b_id)
  INTO v_total, v_client_a, v_client_b
  FROM public.clients;

  SELECT count(*) INTO v_details
  FROM public.client_staff_details;

  IF v_total <> 1 OR v_client_a <> 1 OR v_client_b <> 0 OR v_details <> 1 THEN
    RAISE EXCEPTION
      'FAIL: The manager assigned to Client A did not see exactly Client A.';
  END IF;

  INSERT INTO pg_temp.phase3_test_results
  VALUES (
    'Assigned manager sees only the assigned client',
    true,
    'The manager assignment allowed access to Client A and no other company details.'
  );

  PERFORM pg_catalog.set_config('request.jwt.claim.sub', fixtures.unassigned_manager_id::text, true);
  PERFORM pg_catalog.set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', fixtures.unassigned_manager_id,
      'role', 'authenticated',
      'aal', 'aal1'
    )::text,
    true
  );

  SELECT count(*) INTO v_total
  FROM public.clients;
  SELECT count(*) INTO v_details
  FROM public.client_staff_details;

  IF v_total <> 0 OR v_details <> 0 THEN
    RAISE EXCEPTION 'FAIL: An unassigned manager can read client rows.';
  END IF;

  INSERT INTO pg_temp.phase3_test_results
  VALUES (
    'Unassigned manager sees no client rows',
    true,
    'The unassigned manager received no company or staff-detail rows.'
  );

  PERFORM pg_catalog.set_config('request.jwt.claim.sub', fixtures.account_manager_b_id::text, true);
  PERFORM pg_catalog.set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', fixtures.account_manager_b_id,
      'role', 'authenticated',
      'aal', 'aal1'
    )::text,
    true
  );

  SELECT
    count(*),
    count(*) FILTER (WHERE id = fixtures.client_a_id),
    count(*) FILTER (WHERE id = fixtures.client_b_id)
  INTO v_total, v_client_a, v_client_b
  FROM public.clients;

  SELECT count(*) INTO v_details
  FROM public.client_staff_details;

  IF v_total <> 1 OR v_client_a <> 0 OR v_client_b <> 1 OR v_details <> 1 THEN
    RAISE EXCEPTION
      'FAIL: The account manager did not see exactly Client B.';
  END IF;

  INSERT INTO pg_temp.phase3_test_results
  VALUES (
    'Account manager sees only the assigned company',
    true,
    'The account-manager link allowed access to Client B and no other company details.'
  );

  PERFORM pg_catalog.set_config('request.jwt.claim.sub', fixtures.test_admin_id::text, true);
  PERFORM pg_catalog.set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', fixtures.test_admin_id,
      'role', 'authenticated',
      'aal', 'aal1'
    )::text,
    true
  );

  IF public.is_admin() THEN
    RAISE EXCEPTION 'FAIL: An admin session without aal2 passed is_admin().';
  END IF;

  SELECT count(*) INTO v_total FROM public.clients;
  SELECT count(*) INTO v_details FROM public.client_staff_details;
  SELECT count(*) INTO v_memberships FROM public.client_users;
  SELECT count(*) INTO v_assignments FROM public.staff_assignments;

  IF v_total <> 0
    OR v_details <> 0
    OR v_memberships <> 0
    OR v_assignments <> 0 THEN
    RAISE EXCEPTION 'FAIL: An admin session without aal2 read protected client rows.';
  END IF;

  INSERT INTO pg_temp.phase3_test_results
  VALUES (
    'Admin without aal2 has no admin RLS access',
    true,
    'The admin profile was denied admin access and saw no rows in the four Phase 3 tables.'
  );

  PERFORM pg_catalog.set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', fixtures.test_admin_id,
      'role', 'authenticated',
      'aal', 'aal2'
    )::text,
    true
  );

  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'FAIL: An admin session with aal2 failed is_admin().';
  END IF;

  SELECT count(*) INTO v_total
  FROM public.clients
  WHERE id IN (fixtures.client_a_id, fixtures.client_b_id);

  SELECT count(*) INTO v_details
  FROM public.client_staff_details
  WHERE client_id IN (fixtures.client_a_id, fixtures.client_b_id);

  SELECT count(*) INTO v_memberships
  FROM public.client_users
  WHERE id IN (
    fixtures.client_a_membership_id,
    fixtures.client_b_membership_id
  );

  SELECT count(*) INTO v_assignments
  FROM public.staff_assignments
  WHERE client_id IN (fixtures.client_a_id, fixtures.client_b_id);

  IF v_total <> 2
    OR v_details <> 2
    OR v_memberships <> 2
    OR v_assignments <> 3 THEN
    RAISE EXCEPTION 'FAIL: An admin session with aal2 could not see all fixture rows.';
  END IF;

  INSERT INTO pg_temp.phase3_test_results
  VALUES (
    'Admin with aal2 sees all fixture rows',
    true,
    'The admin passed is_admin() and saw both fixture clients, both memberships, both detail rows, and all three fixture assignments.'
  );
END;
$manager_admin_checks$;

RESET ROLE;

UPDATE public.profiles
SET status = 'invited'::public.profile_status
WHERE id = (
  SELECT client_a_user_id
  FROM pg_temp.phase3_fixture_ids
);

SET LOCAL ROLE authenticated;

SELECT
  pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true),
  pg_catalog.set_config(
    'request.jwt.claim.sub',
    fixtures.client_a_user_id::text,
    true
  ),
  pg_catalog.set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', fixtures.client_a_user_id,
      'role', 'authenticated',
      'aal', 'aal1'
    )::text,
    true
  )
FROM pg_temp.phase3_fixture_ids AS fixtures;

DO $invited_client_isolation_check$
DECLARE
  fixtures record;
  v_count bigint;
BEGIN
  SELECT * INTO fixtures FROM pg_temp.phase3_fixture_ids;

  SELECT count(*) INTO v_count
  FROM public.profiles
  WHERE id = fixtures.client_a_user_id
    AND role = 'client'::public.app_role
    AND status = 'invited'::public.profile_status;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FAIL: The pending client fixture is not invited.';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.client_users;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: An invited client can read membership rows.';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.clients;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: An invited client can read company rows before activation.';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.client_staff_details;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: An invited client can read client staff details.';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.staff_assignments;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: An invited client can read staff assignments.';
  END IF;

  INSERT INTO pg_temp.phase3_test_results
  VALUES (
    'Invited client sees no client or staff rows before activation',
    true,
    'The invited client saw no companies, memberships, client staff details, or staff assignments.'
  );
END;
$invited_client_isolation_check$;

RESET ROLE;

UPDATE public.profiles
SET status = 'suspended'::public.profile_status
WHERE id = (
  SELECT client_a_user_id
  FROM pg_temp.phase3_fixture_ids
);

SET LOCAL ROLE authenticated;

SELECT
  pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true),
  pg_catalog.set_config(
    'request.jwt.claim.sub',
    fixtures.client_a_user_id::text,
    true
  ),
  pg_catalog.set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', fixtures.client_a_user_id,
      'role', 'authenticated',
      'aal', 'aal1'
    )::text,
    true
  )
FROM pg_temp.phase3_fixture_ids AS fixtures;

DO $suspended_client_isolation_check$
DECLARE
  v_count bigint;
BEGIN
  SELECT count(*) INTO v_count
  FROM public.clients;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: A suspended client can read company rows.';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.client_users;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: A suspended client can read membership rows.';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.client_staff_details;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: A suspended client can read client staff details.';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.staff_assignments;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: A suspended client can read staff assignments.';
  END IF;

  INSERT INTO pg_temp.phase3_test_results
  VALUES (
    'Suspended client sees no client or staff rows',
    true,
    'The suspended client saw no companies, memberships, client staff details, or staff assignments.'
  );
END;
$suspended_client_isolation_check$;

RESET ROLE;

UPDATE public.profiles
SET status = 'active'::public.profile_status
WHERE id = (
  SELECT client_a_user_id
  FROM pg_temp.phase3_fixture_ids
);

SET LOCAL ROLE authenticated;

SELECT
  pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true),
  pg_catalog.set_config(
    'request.jwt.claim.sub',
    fixtures.client_a_user_id::text,
    true
  ),
  pg_catalog.set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', fixtures.client_a_user_id,
      'role', 'authenticated',
      'aal', 'aal1'
    )::text,
    true
  )
FROM pg_temp.phase3_fixture_ids AS fixtures;

DO $activated_client_exact_visibility_check$
DECLARE
  fixtures record;
  v_count bigint;
BEGIN
  SELECT * INTO fixtures FROM pg_temp.phase3_fixture_ids;

  SELECT count(*) INTO v_count
  FROM public.clients;
  IF v_count <> 1 THEN
    RAISE EXCEPTION
      'FAIL: An activated client can read rows beyond its own company.';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.clients
  WHERE id = fixtures.client_a_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FAIL: An activated client cannot read its own company.';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.client_users;
  IF v_count <> 1 THEN
    RAISE EXCEPTION
      'FAIL: An activated client can read rows beyond its own membership.';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.client_users
  WHERE id = fixtures.client_a_membership_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FAIL: An activated client cannot read its own membership.';
  END IF;

  INSERT INTO pg_temp.phase3_test_results
  VALUES (
    'Activated client sees exactly its own company and membership',
    true,
    'The activated client saw exactly one company row and its own membership row.'
  );
END;
$activated_client_exact_visibility_check$;

DO $client_a_checks$
DECLARE
  fixtures record;
  v_count bigint;
  v_rows bigint;
BEGIN
  SELECT * INTO fixtures FROM pg_temp.phase3_fixture_ids;

  SELECT count(*) INTO v_count
  FROM public.clients
  WHERE id = fixtures.client_a_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FAIL: Client A cannot read its own company.';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.client_users
  WHERE id = fixtures.client_a_membership_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FAIL: Client A cannot read its own membership.';
  END IF;

  INSERT INTO pg_temp.phase3_test_results
  VALUES (
    'Client A can read only its own company and membership',
    true,
    'The own-company and own-membership rows were visible.'
  );

  SELECT count(*) INTO v_count
  FROM public.clients
  WHERE id = fixtures.client_b_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: Client A read Client B by its exact company UUID.';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.client_users
  WHERE id = fixtures.client_b_membership_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: Client A read Client B by its exact membership UUID.';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.client_staff_details
  WHERE client_id = fixtures.client_b_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: Client A read Client B staff-only details by the exact client UUID.';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.staff_assignments
  WHERE id = fixtures.assignment_b_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: Client A read Client B staff assignment by its exact UUID.';
  END IF;

  UPDATE public.clients
  SET company_name = 'Unauthorized Client A update'
  WHERE id = fixtures.client_b_id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'FAIL: Client A updated Client B company data.';
  END IF;

  UPDATE public.client_users
  SET is_primary_contact = false
  WHERE id = fixtures.client_b_membership_id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'FAIL: Client A updated Client B membership data.';
  END IF;

  UPDATE public.client_staff_details
  SET internal_notes = 'Unauthorized Client A update'
  WHERE client_id = fixtures.client_b_id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'FAIL: Client A updated Client B staff-only details.';
  END IF;

  UPDATE public.staff_assignments
  SET revoked_at = now()
  WHERE id = fixtures.assignment_b_id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'FAIL: Client A updated Client B staff assignment data.';
  END IF;

  INSERT INTO pg_temp.phase3_test_results
  VALUES (
    'Client A cannot read or update Client B using guessed UUIDs',
    true,
    'Direct UUID reads returned no rows and updates affected zero rows across all four Phase 3 tables.'
  );

  SELECT count(*) INTO v_count
  FROM public.client_staff_details
  WHERE client_id IN (fixtures.client_a_id, fixtures.client_b_id);
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: A client read client_staff_details.';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.staff_assignments
  WHERE id IN (fixtures.assignment_a_id, fixtures.assignment_b_id);
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: A client read staff_assignments.';
  END IF;

  INSERT INTO pg_temp.phase3_test_results
  VALUES (
    'Clients cannot read client_staff_details or staff_assignments',
    true,
    'No Client A or Client B rows in either staff-only table were visible.'
  );

  UPDATE public.clients
  SET company_name = '[ROLLBACK TEST] Unauthorized own-company update'
  WHERE id = fixtures.client_a_id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'FAIL: A client updated its own clients row.';
  END IF;

  UPDATE public.client_users
  SET is_primary_contact = false
  WHERE id = fixtures.client_a_membership_id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'FAIL: A client updated its own client_users row.';
  END IF;

  UPDATE public.client_staff_details
  SET internal_notes = 'Unauthorized Client A update'
  WHERE client_id = fixtures.client_a_id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'FAIL: A client updated client_staff_details.';
  END IF;

  UPDATE public.staff_assignments
  SET revoked_at = now()
  WHERE id = fixtures.assignment_a_id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'FAIL: A client updated staff_assignments.';
  END IF;

  BEGIN
    INSERT INTO public.clients (id, company_name)
    VALUES (gen_random_uuid(), '[ROLLBACK TEST] Unauthorized client insert');
    GET DIAGNOSTICS v_rows = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege THEN
    v_rows := 0;
  END;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'FAIL: A client inserted a clients row.';
  END IF;

  BEGIN
    INSERT INTO public.client_staff_details (client_id, status)
    VALUES (fixtures.client_a_id, 'lead');
    GET DIAGNOSTICS v_rows = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege THEN
    v_rows := 0;
  END;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'FAIL: A client inserted a client_staff_details row.';
  END IF;

  BEGIN
    INSERT INTO public.client_users (client_id, user_id)
    VALUES (fixtures.client_a_id, fixtures.client_a_user_id);
    GET DIAGNOSTICS v_rows = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege THEN
    v_rows := 0;
  END;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'FAIL: A client inserted a client_users row.';
  END IF;

  BEGIN
    INSERT INTO public.staff_assignments (
      employee_id,
      client_id,
      assignment_role,
      assigned_by
    )
    VALUES (
      fixtures.assigned_employee_a_id,
      fixtures.client_a_id,
      'employee',
      fixtures.assigned_by_id
    );
    GET DIAGNOSTICS v_rows = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege THEN
    v_rows := 0;
  END;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'FAIL: A client inserted a staff_assignments row.';
  END IF;

  BEGIN
    DELETE FROM public.clients WHERE id = fixtures.client_a_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege THEN
    v_rows := 0;
  END;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'FAIL: A client deleted a clients row.';
  END IF;

  BEGIN
    DELETE FROM public.client_staff_details
    WHERE client_id = fixtures.client_a_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege THEN
    v_rows := 0;
  END;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'FAIL: A client deleted a client_staff_details row.';
  END IF;

  BEGIN
    DELETE FROM public.client_users
    WHERE id = fixtures.client_a_membership_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege THEN
    v_rows := 0;
  END;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'FAIL: A client deleted a client_users row.';
  END IF;

  BEGIN
    DELETE FROM public.staff_assignments
    WHERE id = fixtures.assignment_a_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege THEN
    v_rows := 0;
  END;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'FAIL: A client deleted a staff_assignments row.';
  END IF;

  INSERT INTO pg_temp.phase3_test_results
  VALUES (
    'Clients cannot insert, update, or delete any Phase 3 table row',
    true,
    'All four client update attempts affected zero rows; inserts were denied; deletes were denied or affected zero rows.'
  );
END;
$client_a_checks$;

SELECT
  pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true),
  pg_catalog.set_config(
    'request.jwt.claim.sub',
    fixtures.client_b_user_id::text,
    true
  ),
  pg_catalog.set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', fixtures.client_b_user_id,
      'role', 'authenticated',
      'aal', 'aal1'
    )::text,
    true
  )
FROM pg_temp.phase3_fixture_ids AS fixtures;

DO $client_b_check$
DECLARE
  fixtures record;
  v_count bigint;
BEGIN
  SELECT * INTO fixtures FROM pg_temp.phase3_fixture_ids;

  SELECT count(*) INTO v_count
  FROM public.clients
  WHERE id = fixtures.client_b_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FAIL: Client B cannot read its own company.';
  END IF;

  INSERT INTO pg_temp.phase3_test_results
  VALUES (
    'Client B can read its own company',
    true,
    'Client B sees its own row, confirming the cross-client checks used a real existing row.'
  );
END;
$client_b_check$;

SELECT
  pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true),
  pg_catalog.set_config(
    'request.jwt.claim.sub',
    fixtures.unassigned_employee_id::text,
    true
  ),
  pg_catalog.set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', fixtures.unassigned_employee_id,
      'role', 'authenticated',
      'aal', 'aal1'
    )::text,
    true
  )
FROM pg_temp.phase3_fixture_ids AS fixtures;

DO $unassigned_employee_check$
DECLARE
  v_count bigint;
BEGIN
  SELECT count(*) INTO v_count FROM public.clients;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: An unassigned employee can read client rows.';
  END IF;

  INSERT INTO pg_temp.phase3_test_results
  VALUES (
    'Unassigned employee sees no client rows',
    true,
    'The unassigned employee received zero rows from clients.'
  );
END;
$unassigned_employee_check$;

SELECT
  pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true),
  pg_catalog.set_config(
    'request.jwt.claim.sub',
    fixtures.assigned_employee_a_id::text,
    true
  ),
  pg_catalog.set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', fixtures.assigned_employee_a_id,
      'role', 'authenticated',
      'aal', 'aal1'
    )::text,
    true
  )
FROM pg_temp.phase3_fixture_ids AS fixtures;

DO $assigned_employee_check$
DECLARE
  fixtures record;
  v_total bigint;
  v_client_a bigint;
  v_client_b bigint;
BEGIN
  SELECT * INTO fixtures FROM pg_temp.phase3_fixture_ids;

  SELECT
    count(*),
    count(*) FILTER (WHERE id = fixtures.client_a_id),
    count(*) FILTER (WHERE id = fixtures.client_b_id)
  INTO v_total, v_client_a, v_client_b
  FROM public.clients;

  IF v_total <> 1 OR v_client_a <> 1 OR v_client_b <> 0 THEN
    RAISE EXCEPTION
      'FAIL: An employee assigned to Client A did not see exactly Client A.';
  END IF;

  INSERT INTO pg_temp.phase3_test_results
  VALUES (
    'Assigned employee sees only the assigned client',
    true,
    'The employee assigned to Client A saw exactly one client row: Client A.'
  );
END;
$assigned_employee_check$;

RESET ROLE;

DO $audit_check$
DECLARE
  v_before bigint;
  v_after bigint;
BEGIN
  SELECT audit_count_before
  INTO v_before
  FROM pg_temp.phase3_fixture_ids;

  SELECT count(*) INTO v_after
  FROM public.audit_logs;

  IF v_after <> v_before THEN
    RAISE EXCEPTION
      'FAIL: The Phase 3 isolation test changed the audit log row count.';
  END IF;

  INSERT INTO pg_temp.phase3_test_results
  VALUES (
    'Audit log row count unchanged',
    true,
    'No audit rows were added by the test. The final ROLLBACK also discards all test data.'
  );
END;
$audit_check$;

SELECT test_name, passed, details
FROM pg_temp.phase3_test_results
ORDER BY test_name;

ROLLBACK;
