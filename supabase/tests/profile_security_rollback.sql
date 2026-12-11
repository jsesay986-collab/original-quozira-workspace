-- Manual profile-security test for the Supabase SQL Editor.
-- Run the complete script in one go. It creates synthetic users and rolls
-- every fixture, audit row, and profile change back at the end.
begin;
set transaction isolation level repeatable read;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.clients') is null
    or to_regclass('public.client_users') is null
    or to_regclass('public.staff_assignments') is null
    or to_regclass('public.audit_logs') is null
    or to_regprocedure('public.read_my_profile()') is null
    or to_regprocedure('public.update_my_profile(text,text,text,text)') is null
    or to_regprocedure('public.set_profile_position(uuid,text)') is null
    or to_regprocedure('public.set_profile_avatar_path_by_server(uuid,uuid,text)') is null
    or to_regprocedure('public.list_assigned_client_user_profiles(uuid)') is null
    or to_regprocedure('public.list_client_assigned_staff()') is null
    or to_regprocedure('public.can_view_profile_avatar(uuid)') is null then
    raise exception
      'Profile security test stopped: apply and verify both profile migrations first.';
  end if;

  if not has_function_privilege(
      'service_role',
      'public.set_profile_avatar_path_by_server(uuid,uuid,text)',
      'execute'
    )
    or has_function_privilege(
      'authenticated',
      'public.set_profile_avatar_path_by_server(uuid,uuid,text)',
      'execute'
    ) then
    raise exception
      'Profile security test stopped: the photo-path RPC must be executable only by service_role.';
  end if;

  if not exists (
    select 1
    from public.profiles as profile
    where profile.role in (
      'super_admin'::public.app_role,
      'admin'::public.app_role
    )
      and profile.status = 'active'::public.profile_status
  ) then
    raise exception
      'Profile security test stopped: an active administrator is needed for test assignments.';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_trigger as trigger_info
    where trigger_info.tgrelid = 'auth.users'::regclass
      and not trigger_info.tgisinternal
  ) then
    raise exception
      'Profile security test stopped: auth.users has a custom trigger. Review it before inserting temporary Auth users.';
  end if;
end;
$preflight$;

create temporary table profile_test_fixtures (
  client_a_company_id uuid not null,
  client_b_company_id uuid not null,
  client_a_user_id uuid not null,
  client_b_user_id uuid not null,
  assigned_staff_a_id uuid not null,
  assigned_staff_b_id uuid not null,
  unassigned_staff_id uuid not null,
  invited_staff_id uuid not null,
  test_admin_id uuid not null,
  assigned_by_id uuid not null
) on commit drop;

insert into pg_temp.profile_test_fixtures
select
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
    select profile.id
    from public.profiles as profile
    where profile.role in (
      'super_admin'::public.app_role,
      'admin'::public.app_role
    )
      and profile.status = 'active'::public.profile_status
    order by
      case
        when profile.role = 'super_admin'::public.app_role then 0
        else 1
      end
    limit 1
  );

create temporary table profile_test_results (
  test_name text primary key,
  passed boolean not null,
  details text not null
) on commit drop;

grant select on profile_test_fixtures to authenticated;
grant select, insert on profile_test_results to authenticated;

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
       fixture.email,
       now(),
       jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
       jsonb_build_object('full_name', fixture.full_name)
from pg_temp.profile_test_fixtures as ids
cross join lateral (
  values
    (
      ids.client_a_user_id,
      'profile-test-client-a-' || ids.client_a_user_id::text || '@example.invalid',
      'Profile Test Client A'
    ),
    (
      ids.client_b_user_id,
      'profile-test-client-b-' || ids.client_b_user_id::text || '@example.invalid',
      'Profile Test Client B'
    ),
    (
      ids.assigned_staff_a_id,
      'profile-test-staff-a-' || ids.assigned_staff_a_id::text || '@example.invalid',
      'Profile Test Staff A'
    ),
    (
      ids.assigned_staff_b_id,
      'profile-test-staff-b-' || ids.assigned_staff_b_id::text || '@example.invalid',
      'Profile Test Staff B'
    ),
    (
      ids.unassigned_staff_id,
      'profile-test-unassigned-' || ids.unassigned_staff_id::text || '@example.invalid',
      'Profile Test Unassigned Staff'
    ),
    (
      ids.invited_staff_id,
      'profile-test-invited-' || ids.invited_staff_id::text || '@example.invalid',
      'Profile Test Invited Staff'
    ),
    (
      ids.test_admin_id,
      'profile-test-admin-' || ids.test_admin_id::text || '@example.invalid',
      'Profile Test Admin'
    )
) as fixture(user_id, email, full_name);

insert into public.profiles (
  id,
  email,
  full_name,
  phone,
  role,
  status,
  job_title,
  avatar_path
)
select fixture.user_id,
       fixture.email,
       fixture.full_name,
       fixture.phone,
       fixture.profile_role,
       fixture.profile_status,
       fixture.position,
       fixture.avatar_path
from pg_temp.profile_test_fixtures as ids
cross join lateral (
  values
    (
      ids.client_a_user_id,
      'profile-test-client-a-' || ids.client_a_user_id::text || '@example.invalid',
      'Profile Test Client A',
      '+10000000001',
      'client'::public.app_role,
      'active'::public.profile_status,
      null::text,
      null::text
    ),
    (
      ids.client_b_user_id,
      'profile-test-client-b-' || ids.client_b_user_id::text || '@example.invalid',
      'Profile Test Client B',
      '+10000000002',
      'client'::public.app_role,
      'active'::public.profile_status,
      null::text,
      null::text
    ),
    (
      ids.assigned_staff_a_id,
      'profile-test-staff-a-' || ids.assigned_staff_a_id::text || '@example.invalid',
      'Profile Test Staff A',
      '+10000000003',
      'employee'::public.app_role,
      'active'::public.profile_status,
      'Account Lead A',
      ids.assigned_staff_a_id::text || '.webp'
    ),
    (
      ids.assigned_staff_b_id,
      'profile-test-staff-b-' || ids.assigned_staff_b_id::text || '@example.invalid',
      'Profile Test Staff B',
      '+10000000004',
      'employee'::public.app_role,
      'active'::public.profile_status,
      'Account Lead B',
      ids.assigned_staff_b_id::text || '.webp'
    ),
    (
      ids.unassigned_staff_id,
      'profile-test-unassigned-' || ids.unassigned_staff_id::text || '@example.invalid',
      'Profile Test Unassigned Staff',
      '+10000000005',
      'employee'::public.app_role,
      'active'::public.profile_status,
      'Unassigned',
      null::text
    ),
    (
      ids.invited_staff_id,
      'profile-test-invited-' || ids.invited_staff_id::text || '@example.invalid',
      'Profile Test Invited Staff',
      '+10000000006',
      'employee'::public.app_role,
      'invited'::public.profile_status,
      null::text,
      null::text
    ),
    (
      ids.test_admin_id,
      'profile-test-admin-' || ids.test_admin_id::text || '@example.invalid',
      'Profile Test Admin',
      null::text,
      'admin'::public.app_role,
      'active'::public.profile_status,
      'Initial Position',
      null::text
    )
) as fixture(
  user_id,
  email,
  full_name,
  phone,
  profile_role,
  profile_status,
  position,
  avatar_path
);

insert into public.clients (id, company_name)
select ids.client_a_company_id, '[PROFILE ROLLBACK TEST] Company A'
from pg_temp.profile_test_fixtures as ids
union all
select ids.client_b_company_id, '[PROFILE ROLLBACK TEST] Company B'
from pg_temp.profile_test_fixtures as ids;

insert into public.client_users (client_id, user_id, is_primary_contact)
select ids.client_a_company_id, ids.client_a_user_id, true
from pg_temp.profile_test_fixtures as ids
union all
select ids.client_b_company_id, ids.client_b_user_id, true
from pg_temp.profile_test_fixtures as ids;

insert into public.staff_assignments (
  employee_id,
  client_id,
  assignment_role,
  assigned_by
)
select ids.assigned_staff_a_id, ids.client_a_company_id, 'employee', ids.assigned_by_id
from pg_temp.profile_test_fixtures as ids
union all
select ids.assigned_staff_b_id, ids.client_b_company_id, 'employee', ids.assigned_by_id
from pg_temp.profile_test_fixtures as ids
union all
select ids.invited_staff_id, ids.client_a_company_id, 'employee', ids.assigned_by_id
from pg_temp.profile_test_fixtures as ids;

do $assignment_staging_check$
declare
  fixture record;
begin
  select * into fixture from pg_temp.profile_test_fixtures;

  if not exists (
    select 1
    from public.staff_assignments as assignment
    where assignment.employee_id = fixture.invited_staff_id
      and assignment.client_id = fixture.client_a_company_id
      and assignment.revoked_at is null
  ) then
    raise exception 'FAIL: The invited staff assignment was not staged.';
  end if;
end;
$assignment_staging_check$;

select pg_catalog.set_config(
  'request.jwt.claim.sub',
  (select client_a_user_id::text from pg_temp.profile_test_fixtures),
  true
);
select pg_catalog.set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', (select client_a_user_id from pg_temp.profile_test_fixtures),
    'role', 'authenticated',
    'aal', 'aal1'
  )::text,
  true
);
set local role authenticated;

do $client_a_visibility_check$
declare
  fixture record;
  visible_count integer;
  visible_profile_id uuid;
  visible_name text;
  visible_position text;
  visible_avatar_path text;
  visible_email text;
  visible_phone text;
  other_client_profile_count integer;
  assigned_client_user_count integer;
  denied boolean;
begin
  select * into fixture from pg_temp.profile_test_fixtures;

  select count(*) into visible_count
  from public.list_client_assigned_staff();
  select
    profile_id,
    full_name,
    position,
    avatar_path,
    email,
    phone
  into
    visible_profile_id,
    visible_name,
    visible_position,
    visible_avatar_path,
    visible_email,
    visible_phone
  from public.list_client_assigned_staff()
  where profile_id = fixture.assigned_staff_a_id;

  if visible_count <> 1
    or visible_profile_id <> fixture.assigned_staff_a_id
    or visible_name <> 'Profile Test Staff A'
    or visible_position <> 'Account Lead A'
    or visible_avatar_path <> (fixture.assigned_staff_a_id::text || '.webp')
    or visible_email is not null
    or visible_phone is not null then
    raise exception
      'FAIL: Client A did not see only assigned staff name/photo/position with contact fields hidden.';
  end if;

  if public.can_view_profile_avatar(fixture.assigned_staff_a_id) is not true
    or public.can_view_profile_avatar(fixture.assigned_staff_b_id) is not false then
    raise exception
      'FAIL: Client A avatar access did not follow the staff assignment.';
  end if;

  select count(*) into other_client_profile_count
  from public.profiles
  where id = fixture.client_b_user_id;

  if other_client_profile_count <> 0 then
    raise exception 'FAIL: Client A read another client''s profile directly.';
  end if;

  select count(*) into assigned_client_user_count
  from public.list_assigned_client_user_profiles(fixture.client_b_company_id);

  if assigned_client_user_count <> 0 then
    raise exception 'FAIL: A client read another company''s client user profile.';
  end if;

  denied := false;
  begin
    update public.profiles
    set job_title = 'Unauthorized Position'
    where id = fixture.client_a_user_id;
  exception
    when insufficient_privilege then denied := true;
  end;
  if not denied then
    raise exception 'FAIL: A user changed their own position.';
  end if;

  denied := false;
  begin
    update public.profiles
    set avatar_path = '00000000-0000-0000-0000-000000000001.webp'
    where id = fixture.client_a_user_id;
  exception
    when insufficient_privilege then denied := true;
  end;
  if not denied then
    raise exception 'FAIL: A user changed their own avatar path.';
  end if;

  denied := false;
  begin
    update public.profiles
    set role = 'admin'::public.app_role
    where id = fixture.client_a_user_id;
  exception
    when insufficient_privilege then denied := true;
  end;
  if not denied then
    raise exception 'FAIL: A user changed their own role.';
  end if;

  perform public.update_my_profile(
    'Client A Updated',
    '+10000000011',
    'A short profile bio',
    'UTC'
  );

  if not exists (
    select 1
    from public.read_my_profile() as own_profile
    where own_profile.profile_id = fixture.client_a_user_id
      and own_profile.full_name = 'Client A Updated'
      and own_profile.phone = '+10000000011'
      and own_profile.bio = 'A short profile bio'
      and own_profile.position is null
  ) then
    raise exception 'FAIL: A user could not read/update only their editable profile fields.';
  end if;

  insert into pg_temp.profile_test_results
  values (
    'Client profile isolation and self-service fields',
    true,
    'Client A saw only assigned staff name/photo/position; contact fields were hidden; another client profile was inaccessible; self-editing was limited to approved fields.'
  );
end;
$client_a_visibility_check$;

reset role;

select pg_catalog.set_config(
  'request.jwt.claim.sub',
  (select assigned_staff_a_id::text from pg_temp.profile_test_fixtures),
  true
);
select pg_catalog.set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', (select assigned_staff_a_id from pg_temp.profile_test_fixtures),
    'role', 'authenticated',
    'aal', 'aal1'
  )::text,
  true
);
set local role authenticated;

do $assigned_staff_visibility_check$
declare
  fixture record;
  client_a_profiles integer;
  client_b_profiles integer;
begin
  select * into fixture from pg_temp.profile_test_fixtures;

  select count(*) into client_a_profiles
  from public.list_assigned_client_user_profiles(fixture.client_a_company_id);
  select count(*) into client_b_profiles
  from public.list_assigned_client_user_profiles(fixture.client_b_company_id);

  if client_a_profiles <> 1 or client_b_profiles <> 0 then
    raise exception
      'FAIL: Assigned staff did not see only their assigned client users.';
  end if;

  if public.can_view_profile_avatar(fixture.client_a_user_id) is not true
    or public.can_view_profile_avatar(fixture.client_b_user_id) is not false then
    raise exception
      'FAIL: Assigned staff avatar access did not follow the client assignment.';
  end if;

  insert into pg_temp.profile_test_results
  values (
    'Assigned staff client-user visibility',
    true,
    'Staff assigned to Company A saw Company A client users and could not see Company B profiles or avatar paths.'
  );
end;
$assigned_staff_visibility_check$;

reset role;

select pg_catalog.set_config(
  'request.jwt.claim.sub',
  (select unassigned_staff_id::text from pg_temp.profile_test_fixtures),
  true
);
select pg_catalog.set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', (select unassigned_staff_id from pg_temp.profile_test_fixtures),
    'role', 'authenticated',
    'aal', 'aal1'
  )::text,
  true
);
set local role authenticated;

do $unassigned_staff_visibility_check$
declare
  fixture record;
  client_profiles integer;
begin
  select * into fixture from pg_temp.profile_test_fixtures;

  select count(*) into client_profiles
  from public.list_assigned_client_user_profiles(fixture.client_a_company_id);

  if client_profiles <> 0
    or public.can_view_profile_avatar(fixture.client_a_user_id) is not false then
    raise exception 'FAIL: Unassigned staff saw client profiles or photos.';
  end if;

  insert into pg_temp.profile_test_results
  values (
    'Unassigned staff sees no client profiles',
    true,
    'The unassigned employee received no client profile rows and no avatar access.'
  );
end;
$unassigned_staff_visibility_check$;

reset role;

select pg_catalog.set_config(
  'request.jwt.claim.sub',
  (select invited_staff_id::text from pg_temp.profile_test_fixtures),
  true
);
select pg_catalog.set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', (select invited_staff_id from pg_temp.profile_test_fixtures),
    'role', 'authenticated',
    'aal', 'aal1'
  )::text,
  true
);
set local role authenticated;

do $invited_staff_visibility_check$
declare
  fixture record;
  client_profiles integer;
begin
  select * into fixture from pg_temp.profile_test_fixtures;

  select count(*) into client_profiles
  from public.list_assigned_client_user_profiles(fixture.client_a_company_id);

  if public.is_assigned_to_client(fixture.client_a_company_id)
    or client_profiles <> 0
    or public.can_view_profile_avatar(fixture.client_a_user_id) is not false then
    raise exception 'FAIL: A staged invited assignment granted access before activation.';
  end if;

  insert into pg_temp.profile_test_results
  values (
    'Invited assignment remains inactive',
    true,
    'The assignment was safely staged, but an invited user received no client-data or avatar access.'
  );
end;
$invited_staff_visibility_check$;

reset role;

update public.profiles
set status = 'active'::public.profile_status
where id = (
  select invited_staff_id
  from pg_temp.profile_test_fixtures
);

select pg_catalog.set_config(
  'request.jwt.claim.sub',
  (select invited_staff_id::text from pg_temp.profile_test_fixtures),
  true
);
select pg_catalog.set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', (select invited_staff_id from pg_temp.profile_test_fixtures),
    'role', 'authenticated',
    'aal', 'aal1'
  )::text,
  true
);
set local role authenticated;

do $activated_staff_visibility_check$
declare
  fixture record;
  client_profiles integer;
begin
  select * into fixture from pg_temp.profile_test_fixtures;

  select count(*) into client_profiles
  from public.list_assigned_client_user_profiles(fixture.client_a_company_id);

  if not public.is_assigned_to_client(fixture.client_a_company_id)
    or client_profiles <> 1 then
    raise exception 'FAIL: The staged assignment did not become effective after activation.';
  end if;

  insert into pg_temp.profile_test_results
  values (
    'Assignment activates with staff profile',
    true,
    'After the invited staff profile became active, its staged Company A assignment granted access only to Company A.'
  );
end;
$activated_staff_visibility_check$;

reset role;

select pg_catalog.set_config(
  'request.jwt.claim.sub',
  (select test_admin_id::text from pg_temp.profile_test_fixtures),
  true
);
select pg_catalog.set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', (select test_admin_id from pg_temp.profile_test_fixtures),
    'role', 'authenticated',
    'aal', 'aal1'
  )::text,
  true
);
set local role authenticated;

do $admin_aal1_position_check$
declare
  fixture record;
  denied boolean := false;
  unchanged boolean;
begin
  select * into fixture from pg_temp.profile_test_fixtures;

  begin
    perform public.set_profile_position(
      fixture.assigned_staff_a_id,
      'Must Not Be Applied'
    );
  exception
    when raise_exception then denied := true;
  end;

  select profile.job_title = 'Account Lead A'
  into unchanged
  from public.profiles as profile
  where profile.id = fixture.assigned_staff_a_id;

  if not denied or unchanged is distinct from true then
    raise exception 'FAIL: An Administrator with AAL1 changed a position.';
  end if;

  insert into pg_temp.profile_test_results
  values (
    'AAL1 administrator cannot set positions',
    true,
    'The Administrator position change was rejected at AAL1 and the profile remained unchanged.'
  );
end;
$admin_aal1_position_check$;

reset role;

select pg_catalog.set_config(
  'request.jwt.claim.sub',
  (select test_admin_id::text from pg_temp.profile_test_fixtures),
  true
);
select pg_catalog.set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', (select test_admin_id from pg_temp.profile_test_fixtures),
    'role', 'authenticated',
    'aal', 'aal2'
  )::text,
  true
);
set local role authenticated;

do $admin_aal2_audit_check$
declare
  fixture record;
  current_position text;
  audit_found boolean;
begin
  select * into fixture from pg_temp.profile_test_fixtures;

  perform public.set_profile_position(
    fixture.assigned_staff_a_id,
    'Position Set at AAL2'
  );
  perform public.set_profile_client_contact_visibility(
    fixture.assigned_staff_a_id,
    true,
    false
  );

  select profile.job_title
  into current_position
  from public.profiles as profile
  where profile.id = fixture.assigned_staff_a_id;

  select exists (
    select 1
    from public.audit_logs as audit
    where audit.actor_id = fixture.test_admin_id
      and audit.action = 'profile.position_changed'
      and audit.entity_id = fixture.assigned_staff_a_id
      and audit.old_data = jsonb_build_object('position', 'Account Lead A')
      and audit.new_data = jsonb_build_object('position', 'Position Set at AAL2')
      and not (audit.old_data ? 'bio')
      and not (audit.new_data ? 'bio')
  )
  into audit_found;

  if current_position <> 'Position Set at AAL2' or not audit_found then
    raise exception
      'FAIL: AAL2 position changes were not applied and audited without bio data.';
  end if;

  insert into pg_temp.profile_test_results
  values (
    'AAL2 position update and audit',
    true,
    'An AAL2 Administrator updated the position; old/new position values were audited and no bio was included.'
  );
end;
$admin_aal2_audit_check$;

reset role;

select public.set_profile_avatar_path_by_server(
  (select assigned_staff_a_id from pg_temp.profile_test_fixtures),
  (select assigned_staff_a_id from pg_temp.profile_test_fixtures),
  '00000000-0000-0000-0000-000000000001.webp'
);

reset role;

do $photo_audit_check$
declare
  fixture record;
  audit_found boolean;
begin
  select * into fixture from pg_temp.profile_test_fixtures;

  select exists (
    select 1
    from public.audit_logs as audit
    where audit.actor_id = fixture.assigned_staff_a_id
      and audit.action = 'profile.photo_changed'
      and audit.entity_id = fixture.assigned_staff_a_id
      and audit.old_data = jsonb_build_object(
        'avatar_path',
        fixture.assigned_staff_a_id::text || '.webp'
      )
      and audit.new_data = jsonb_build_object(
        'avatar_path',
        '00000000-0000-0000-0000-000000000001.webp'
      )
      and not (audit.old_data ? 'bio')
      and not (audit.new_data ? 'bio')
  )
  into audit_found;

  if not audit_found then
    raise exception
      'FAIL: The old photo path was not audited for cleanup without logging bio data.';
  end if;

  insert into pg_temp.profile_test_results
  values (
    'Photo replacement audit retains old path',
    true,
    'The photo-change audit contains the old path for cleanup and the new path, with no bio data.'
  );
end;
$photo_audit_check$;

select pg_catalog.set_config(
  'request.jwt.claim.sub',
  (select client_a_user_id::text from pg_temp.profile_test_fixtures),
  true
);
select pg_catalog.set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', (select client_a_user_id from pg_temp.profile_test_fixtures),
    'role', 'authenticated',
    'aal', 'aal1'
  )::text,
  true
);
set local role authenticated;

do $client_contact_visibility_check$
declare
  fixture record;
  visible_email text;
  visible_phone text;
begin
  select * into fixture from pg_temp.profile_test_fixtures;

  select staff.email, staff.phone
  into visible_email, visible_phone
  from public.list_client_assigned_staff() as staff
  where staff.profile_id = fixture.assigned_staff_a_id;

  if visible_email is null
    or visible_phone is not null then
    raise exception
      'FAIL: Client contact fields did not follow the per-profile administrator setting.';
  end if;

  insert into pg_temp.profile_test_results
  values (
    'Client contact visibility is opt-in',
    true,
    'Email was shown only after its administrator toggle was enabled; phone remained hidden.'
  );
end;
$client_contact_visibility_check$;

reset role;

select test_name, passed, details
from pg_temp.profile_test_results
order by test_name;

rollback;
