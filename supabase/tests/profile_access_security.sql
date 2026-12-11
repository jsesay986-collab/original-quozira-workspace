-- Draft only: synthetic, rollback-only profile/photo access test.
-- Run only after migration review and approval.
begin;
set transaction isolation level repeatable read;

create temporary table profile_fixture_ids (
  super_admin_id uuid,
  admin_id uuid,
  manager_id uuid,
  employee_id uuid,
  client_a_id uuid,
  client_b_id uuid,
  company_a_id uuid,
  company_b_id uuid
) on commit drop;

insert into pg_temp.profile_fixture_ids
values (
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  gen_random_uuid(), gen_random_uuid()
);

create temporary table profile_test_results (
  test_name text primary key,
  passed boolean not null
) on commit drop;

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
       'profile-draft-' || fixture.role_name || '-'
         || fixture.user_id::text || '@example.invalid',
       now()
from pg_temp.profile_fixture_ids as ids
cross join lateral (
  values
    (ids.super_admin_id, 'super-admin'),
    (ids.admin_id, 'admin'),
    (ids.manager_id, 'manager'),
    (ids.employee_id, 'employee'),
    (ids.client_a_id, 'client-a'),
    (ids.client_b_id, 'client-b')
) as fixture(user_id, role_name);

insert into public.profiles (id, email, role, status)
select fixture.user_id,
       'profile-draft-' || fixture.role_name || '-'
         || fixture.user_id::text || '@example.invalid',
       fixture.app_role,
       'active'::public.profile_status
from pg_temp.profile_fixture_ids as ids
cross join lateral (
  values
    (ids.super_admin_id, 'super-admin', 'super_admin'::public.app_role),
    (ids.admin_id, 'admin', 'admin'::public.app_role),
    (ids.manager_id, 'manager', 'manager'::public.app_role),
    (ids.employee_id, 'employee', 'employee'::public.app_role),
    (ids.client_a_id, 'client-a', 'client'::public.app_role),
    (ids.client_b_id, 'client-b', 'client'::public.app_role)
) as fixture(user_id, role_name, app_role);

do $fixtures$
declare
  fixture record;
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  insert into public.clients (id, company_name)
  values
    (fixture.company_a_id, '[PROFILE TEST] Company A'),
    (fixture.company_b_id, '[PROFILE TEST] Company B');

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
    (fixture.employee_id, fixture.company_a_id, 'employee', fixture.super_admin_id);
end;
$fixtures$;

do $self_profile$
declare
  fixture record;
  before_row record;
  after_row record;
begin
  select * into fixture from pg_temp.profile_fixture_ids;
  perform pg_temp.profile_set_actor(fixture.employee_id, 'aal1');

  select * into before_row
  from public.profiles
  where id = fixture.employee_id;

  perform public.update_my_profile(
    'Synthetic Updated Name',
    '12345',
    'Synthetic profile biography',
    'UTC'
  );

  select * into after_row
  from public.profiles
  where id = fixture.employee_id;

  if after_row.full_name is distinct from 'Synthetic Updated Name'
    or after_row.phone is distinct from '12345'
    or after_row.bio is distinct from 'Synthetic profile biography'
    or after_row.role is distinct from before_row.role
    or after_row.status is distinct from before_row.status
    or after_row.job_title is distinct from before_row.job_title
    or after_row.email is distinct from before_row.email
    or after_row.avatar_path is distinct from before_row.avatar_path then
    raise exception 'FAIL: Self profile update crossed protected fields.';
  end if;

  insert into pg_temp.profile_test_results
  values ('Self profile changes only permitted fields', true);
end;
$self_profile$;

do $position_visibility$
declare
  fixture record;
  denied boolean;
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  perform pg_temp.profile_set_actor(fixture.admin_id, 'aal1');
  denied := false;
  begin
    perform public.set_profile_position(
      fixture.employee_id,
      'Client Service Agent'
    );
  exception when others then
    denied := true;
  end;
  if not denied then
    raise exception 'FAIL: AAL1 admin set a position.';
  end if;

  perform pg_temp.profile_set_actor(fixture.admin_id, 'aal2');
  perform public.set_profile_position(
    fixture.employee_id,
    'Client Service Agent'
  );
  perform public.set_profile_client_contact_visibility(
    fixture.employee_id,
    true,
    false
  );

  if not exists (
    select 1
    from public.profiles
    where id = fixture.employee_id
      and job_title = 'Client Service Agent'
      and client_email_visible
      and not client_phone_visible
  ) then
    raise exception 'FAIL: Position or contact visibility was not applied.';
  end if;

  insert into pg_temp.profile_test_results
  values ('AAL2 admin can set position and visibility', true);
end;
$position_visibility$;

do $client_visibility$
declare
  fixture record;
  visible_count integer;
begin
  select * into fixture from pg_temp.profile_fixture_ids;
  perform pg_temp.profile_set_actor(fixture.client_a_id, 'aal1');

  select count(*)
  into visible_count
  from public.list_client_assigned_staff();

  if visible_count <> 2 then
    raise exception
      'FAIL: Client A did not see exactly its assigned staff.';
  end if;

  perform pg_temp.profile_set_actor(fixture.client_b_id, 'aal1');
  select count(*)
  into visible_count
  from public.list_client_assigned_staff();

  if visible_count <> 0 then
    raise exception
      'FAIL: Client B saw staff assigned only to Client A.';
  end if;

  insert into pg_temp.profile_test_results
  values ('Assigned staff is company-scoped', true);
end;
$client_visibility$;

do $avatar_access$
declare
  fixture record;
begin
  select * into fixture from pg_temp.profile_fixture_ids;

  perform pg_temp.profile_set_actor(fixture.employee_id, 'aal1');
  if not public.can_view_profile_avatar(fixture.employee_id) then
    raise exception
      'FAIL: Active employee cannot view its own avatar.';
  end if;

  perform pg_temp.profile_set_actor(fixture.admin_id, 'aal2');
  if not public.can_view_profile_avatar(fixture.employee_id) then
    raise exception 'FAIL: AAL2 admin cannot view employee avatar.';
  end if;

  insert into pg_temp.profile_test_results
  values ('Admin and owner avatar access is guarded', true);
end;
$avatar_access$;

select test_name, passed
from pg_temp.profile_test_results
order by test_name;

rollback;
