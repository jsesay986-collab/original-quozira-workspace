-- Rollback-only security test for profile fields, positions and photo visibility.
-- Use synthetic rows only and run after reviewing and approving the migrations.
begin;
set transaction isolation level repeatable read;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.clients') is null
    or to_regclass('public.client_users') is null
    or to_regclass('public.staff_assignments') is null
    or to_regclass('public.client_staff_details') is null
    or to_regclass('public.profile_photo_cleanup') is null
    or to_regprocedure('public.read_my_profile()') is null
    or to_regprocedure('public.update_my_profile(text,text,text,text)') is null
    or to_regprocedure('public.set_profile_position(uuid,text)') is null
    or to_regprocedure('public.set_profile_client_contact_visibility(uuid,boolean,boolean)') is null
    or to_regprocedure('public.set_profile_avatar_path_by_server(uuid,uuid,text)') is null
    or to_regprocedure('public.list_assigned_client_user_profiles(uuid)') is null
    or to_regprocedure('public.list_client_assigned_staff()') is null
    or to_regprocedure('public.list_client_assigned_staff_contact()') is null
    or to_regprocedure('public.can_view_profile_avatar(uuid)') is null then
    raise exception
      'Draft test stopped: apply and verify all profile migrations first.';
  end if;
end;
$preflight$;

create temporary table profile_fixture_ids (
  super_admin_id uuid,
  admin_id uuid,
  manager_id uuid,
  assigned_employee_id uuid,
  company_b_employee_id uuid,
  client_a_id uuid,
  client_b_id uuid,
  company_a_id uuid,
  company_b_id uuid
) on commit drop;

insert into pg_temp.profile_fixture_ids
values (
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid()
);

create temporary table profile_test_results (
  test_name text primary key,
  passed boolean not null
) on commit drop;

grant select on pg_temp.profile_fixture_ids to authenticated;
grant select, insert on pg_temp.profile_test_results to authenticated;

create function pg_temp.profile_set_actor(test_user_id uuid, aal text)
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', test_user_id::text, true);
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', test_user_id,
      'role', 'authenticated',
      'aal', aal
    )::text,
    true
  );
end;
$$;

insert into auth.users (
  id, aud, role, email, email_confirmed_at
)
select fixture.user_id,
       'authenticated',
       'authenticated',
       'profile-security-' || fixture.role_name || '-'
         || fixture.user_id::text || '@example.invalid',
       now()
from pg_temp.profile_fixture_ids as ids
cross join lateral (
  values
    (ids.super_admin_id, 'super-admin'),
    (ids.admin_id, 'admin'),
    (ids.manager_id, 'manager'),
    (ids.assigned_employee_id, 'assigned-employee'),
    (ids.company_b_employee_id, 'company-b-employee'),
    (ids.client_a_id, 'client-a'),
    (ids.client_b_id, 'client-b')
) as fixture(user_id, role_name);

insert into public.profiles (
  id, email, full_name, role, status, job_title, avatar_path
)
select fixture.user_id,
       'profile-security-' || fixture.role_name || '-'
         || fixture.user_id::text || '@example.invalid',
       fixture.role_name,
       fixture.app_role,
       'active'::public.profile_status,
       fixture.position,
       fixture.avatar_path
from pg_temp.profile_fixture_ids as ids
cross join lateral (
  values
    (ids.super_admin_id, 'super-admin', 'super_admin'::public.app_role,
      'CEO & Founder', null::text),
    (ids.admin_id, 'admin', 'admin'::public.app_role,
      'Administrator', null::text),
    (ids.manager_id, 'manager', 'manager'::public.app_role,
      'Account Manager', null::text),
    (ids.assigned_employee_id, 'assigned-employee', 'employee'::public.app_role,
      'Client Service Agent',
      '10000000-0000-4000-8000-000000000001.webp'),
    (ids.company_b_employee_id, 'company-b-employee', 'employee'::public.app_role,
      'Company B Employee', null::text),
    (ids.client_a_id, 'client-a', 'client'::public.app_role,
      null::text, null::text),
    (ids.client_b_id, 'client-b', 'client'::public.app_role,
      null::text, null::text)
) as fixture(user_id, role_name, app_role, position, avatar_path);

do $fixtures$
declare
  fixture record;
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  insert into public.clients (id, company_name)
  values
    (fixture.company_a_id, '[PROFILE SECURITY TEST] Company A'),
    (fixture.company_b_id, '[PROFILE SECURITY TEST] Company B');

  insert into public.client_users (client_id, user_id)
  values
    (fixture.company_a_id, fixture.client_a_id),
    (fixture.company_b_id, fixture.client_b_id);

  insert into public.staff_assignments (
    employee_id,
    client_id,
    assignment_role,
    assigned_by
  )
  values
    (fixture.manager_id, fixture.company_a_id, 'manager', fixture.super_admin_id),
    (fixture.assigned_employee_id, fixture.company_a_id, 'employee',
      fixture.super_admin_id),
    (fixture.company_b_employee_id, fixture.company_b_id, 'employee',
      fixture.super_admin_id);
end;
$fixtures$;

set local role authenticated;
select pg_temp.profile_set_actor(
  (select assigned_employee_id from pg_temp.profile_fixture_ids),
  'aal1'
);

do $self_profile_boundaries$
declare
  fixture record;
  before_row record;
  after_row record;
  denied_position boolean := false;
  denied_avatar_path boolean := false;
  denied_avatar_url boolean := false;
  denied_role boolean := false;
  denied_long_bio boolean := false;
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  select profile.role, profile.job_title, profile.avatar_path,
         profile.avatar_url
  into before_row
  from public.profiles as profile
  where profile.id = fixture.assigned_employee_id;

  perform public.update_my_profile(
    'Synthetic Updated Name',
    '12345',
    'Synthetic profile biography',
    'UTC'
  );

  begin
    perform public.update_my_profile(
      'Synthetic Updated Name',
      '12345',
      repeat('x', 501),
      'UTC'
    );
  exception when others then
    denied_long_bio := true;
  end;

  begin
    update public.profiles
    set job_title = 'Self-assigned position'
    where id = fixture.assigned_employee_id;
  exception when insufficient_privilege then
    denied_position := true;
  end;

  begin
    update public.profiles
    set avatar_path = '20000000-0000-4000-8000-000000000002.webp'
    where id = fixture.assigned_employee_id;
  exception when insufficient_privilege then
    denied_avatar_path := true;
  end;

  begin
    update public.profiles
    set avatar_url = 'https://example.invalid/avatar.png'
    where id = fixture.assigned_employee_id;
  exception when insufficient_privilege then
    denied_avatar_url := true;
  end;

  begin
    update public.profiles
    set role = 'admin'::public.app_role
    where id = fixture.assigned_employee_id;
  exception when insufficient_privilege then
    denied_role := true;
  end;

  select profile.role, profile.job_title, profile.avatar_path,
         profile.avatar_url, profile.full_name, profile.phone,
         profile.bio, profile.timezone
  into after_row
  from public.profiles as profile
  where profile.id = fixture.assigned_employee_id;

  if not denied_position
    or not denied_avatar_path
    or not denied_avatar_url
    or not denied_role
    or not denied_long_bio then
    raise exception
      'FAIL: A user could directly update a protected profile field.';
  end if;

  if after_row.role is distinct from before_row.role
    or after_row.job_title is distinct from before_row.job_title
    or after_row.avatar_path is distinct from before_row.avatar_path
    or after_row.avatar_url is distinct from before_row.avatar_url
    or after_row.full_name is distinct from 'Synthetic Updated Name'
    or after_row.phone is distinct from '12345'
    or after_row.bio is distinct from 'Synthetic profile biography'
    or after_row.timezone is distinct from 'UTC' then
    raise exception 'FAIL: Self-service changed protected fields or missed editable fields.';
  end if;

  insert into pg_temp.profile_test_results
  values ('Own profile edits are limited to editable fields', true);
end;
$self_profile_boundaries$;

select pg_temp.profile_set_actor(
  (select admin_id from pg_temp.profile_fixture_ids),
  'aal1'
);

do $aal1_position_denial$
declare
  fixture record;
  denied boolean := false;
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  begin
    perform public.set_profile_position(
      fixture.assigned_employee_id,
      'Unauthorized position'
    );
  exception when others then
    denied := true;
  end;

  if not denied then
    raise exception 'FAIL: An AAL1 admin set a profile position.';
  end if;

  insert into pg_temp.profile_test_results
  values ('AAL1 administrator cannot set a position', true);
end;
$aal1_position_denial$;

select pg_temp.profile_set_actor(
  (select admin_id from pg_temp.profile_fixture_ids),
  'aal2'
);

do $admin_position_and_contact_setting$
declare
  fixture record;
  self_position_denied boolean := false;
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  begin
    perform public.set_profile_position(
      fixture.admin_id,
      'Self-assigned administrator title'
    );
  exception when others then
    self_position_denied := true;
  end;
  if not self_position_denied then
    raise exception 'FAIL: An administrator changed their own position.';
  end if;

  perform public.set_profile_position(
    fixture.assigned_employee_id,
    'Client Success Specialist'
  );

  if not exists (
    select 1
    from public.profiles as profile
    where profile.id = fixture.assigned_employee_id
      and profile.job_title = 'Client Success Specialist'
    and not profile.client_email_visible
      and not profile.client_phone_visible
  ) then
  raise exception 'FAIL: AAL2 administrator could not set the position.';
  end if;

  insert into pg_temp.profile_test_results
  values ('AAL2 administrator can set position and visibility', true);
end;
$admin_position_and_contact_setting$;

select pg_temp.profile_set_actor(
  (select client_a_id from pg_temp.profile_fixture_ids),
  'aal1'
);

do $client_visibility$
declare
  fixture record;
  visible_count integer;
  visible_name text;
  visible_position text;
  visible_avatar text;
  visible_email text;
  visible_phone text;
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  select count(*)
  into visible_count
  from public.profiles as profile
  where profile.id = fixture.client_b_id;

  if visible_count <> 0 then
    raise exception 'FAIL: A client can read another company client profile.';
  end if;

  select count(*)
  into visible_count
  from public.list_client_assigned_staff();

  if visible_count <> 2 then
    raise exception 'FAIL: Client A did not see exactly its assigned staff.';
  end if;

  if pg_catalog.pg_get_function_result(
    'public.list_client_assigned_staff()'::regprocedure
  ) ~* '(email|phone)' then
    raise exception 'FAIL: The client staff-list function exposes contact fields.';
  end if;

  select staff.full_name, staff."position", staff.avatar_path
  into visible_name, visible_position, visible_avatar
  from public.list_client_assigned_staff() as staff
  where staff.profile_id = fixture.assigned_employee_id;

  if visible_name <> 'Synthetic Updated Name'
    or visible_position <> 'Client Success Specialist'
    or visible_avatar <> '10000000-0000-4000-8000-000000000001.webp' then
    raise exception 'FAIL: Assigned staff display fields were incomplete.';
  end if;

  select contact.email, contact.phone
  into visible_email, visible_phone
  from public.list_client_assigned_staff_contact() as contact
  where contact.profile_id = fixture.assigned_employee_id;

  if visible_email is not null or visible_phone is not null then
    raise exception 'FAIL: Client contact fields were visible without permission.';
  end if;

  if not public.can_view_profile_avatar(fixture.assigned_employee_id) then
    raise exception 'FAIL: Client could not view assigned staff photo.';
  end if;

  insert into pg_temp.profile_test_results
  values ('Client sees assigned staff display fields only by default', true);
end;
$client_visibility$;

select pg_temp.profile_set_actor(
  (select admin_id from pg_temp.profile_fixture_ids),
  'aal2'
);

do $admin_enables_email_visibility$
declare
  fixture record;
begin
  select * into fixture from pg_temp.profile_fixture_ids;
  perform public.set_profile_client_contact_visibility(
    fixture.assigned_employee_id,
    true,
    false
  );
end;
$admin_enables_email_visibility$;

select pg_temp.profile_set_actor(
  (select client_a_id from pg_temp.profile_fixture_ids),
  'aal1'
);

do $client_contact_opt_in$
declare
  fixture record;
  visible_email text;
  visible_phone text;
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  select contact.email, contact.phone
  into visible_email, visible_phone
  from public.list_client_assigned_staff_contact() as contact
  where contact.profile_id = fixture.assigned_employee_id;

  if visible_email is null
    or visible_phone is not null then
    raise exception 'FAIL: The administrator contact opt-in was not respected.';
  end if;

  insert into pg_temp.profile_test_results
  values ('Client contact visibility requires administrator opt-in', true);
end;
$client_contact_opt_in$;

select pg_temp.profile_set_actor(
  (select assigned_employee_id from pg_temp.profile_fixture_ids),
  'aal1'
);

do $assigned_staff_client_profiles$
declare
  fixture record;
  visible_count integer;
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  select count(*)
  into visible_count
  from public.list_assigned_client_user_profiles(fixture.company_a_id)
  where profile_id = fixture.client_a_id;

  if visible_count <> 1 then
    raise exception 'FAIL: Assigned staff could not see their client user profile.';
  end if;

  insert into pg_temp.profile_test_results
  values ('Assigned staff can view their client users', true);
end;
$assigned_staff_client_profiles$;

select pg_temp.profile_set_actor(
  (select company_b_employee_id from pg_temp.profile_fixture_ids),
  'aal1'
);

do $unassigned_staff_denial$
declare
  fixture record;
  visible_count integer;
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  select count(*)
  into visible_count
  from public.list_assigned_client_user_profiles(fixture.company_a_id);

  if visible_count <> 0 then
    raise exception 'FAIL: Staff assigned to Company B saw a Company A client user.';
  end if;

  insert into pg_temp.profile_test_results
  values ('Staff cannot view client users outside their assignments', true);
end;
$unassigned_staff_denial$;

select pg_temp.profile_set_actor(
  (select client_b_id from pg_temp.profile_fixture_ids),
  'aal1'
);

do $company_isolation$
declare
  fixture record;
  visible_count integer;
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  select count(*)
  into visible_count
  from public.list_client_assigned_staff();

  if visible_count <> 1
    or not exists (
      select 1
      from public.list_client_assigned_staff() as staff
      where staff.profile_id = fixture.company_b_employee_id
    )
    or exists (
      select 1
      from public.list_client_assigned_staff() as staff
      where staff.profile_id = fixture.assigned_employee_id
    )
    or public.can_view_profile_avatar(fixture.assigned_employee_id) then
    raise exception 'FAIL: Client B saw Client A assigned staff or photo.';
  end if;

  insert into pg_temp.profile_test_results
  values ('Clients cannot see another company assigned staff', true);
end;
$company_isolation$;

reset role;

do $photo_audit_cleanup$
declare
  fixture record;
  audit_text text;
  old_path constant text := '10000000-0000-4000-8000-000000000001.webp';
  new_path constant text := '20000000-0000-4000-8000-000000000002.webp';
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  if has_function_privilege(
    'authenticated',
    'public.set_profile_avatar_path_by_server(uuid,uuid,text)',
    'EXECUTE'
  ) or not has_function_privilege(
    'service_role',
    'public.set_profile_avatar_path_by_server(uuid,uuid,text)',
    'EXECUTE'
  ) then
    raise exception
      'FAIL: Profile photo path mutation has an unexpected function grant.';
  end if;

  perform public.set_profile_avatar_path_by_server(
    fixture.assigned_employee_id,
    fixture.assigned_employee_id,
    new_path
  );

  if not exists (
    select 1
    from public.profiles as profile
    where profile.id = fixture.assigned_employee_id
      and profile.avatar_path = new_path
  ) or not exists (
    select 1
    from public.profile_photo_cleanup as cleanup
    where cleanup.profile_id = fixture.assigned_employee_id
      and cleanup.storage_path = old_path
      and cleanup.cleaned_at is null
  ) then
    raise exception
      'FAIL: Replaced profile photos were not recorded for cleanup.';
  end if;

  select coalesce(log_row.old_data::text, '')
      || coalesce(log_row.new_data::text, '')
  into audit_text
  from public.audit_logs as log_row
  where log_row.action = 'profile.photo_changed'
    and log_row.entity_id = fixture.assigned_employee_id
  order by log_row.created_at desc
  limit 1;

  if audit_text is null
    or audit_text not ilike '%' || old_path || '%'
    or audit_text not ilike '%' || new_path || '%'
    or audit_text ilike '%Synthetic profile biography%' then
    raise exception
      'FAIL: Photo audit data was missing paths or included bio text.';
  end if;

  insert into pg_temp.profile_test_results
  values (
    'Photo replacement audits paths and queues old objects without bio',
    true
  );
end;
$photo_audit_cleanup$;

select test_name, passed
from pg_temp.profile_test_results
order by test_name;

rollback;
