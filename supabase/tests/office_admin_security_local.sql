begin;

do $guard$
begin
  if coalesce(current_setting('office_admin.local_only_test', true), '') <> 'on' then
    raise exception 'This rollback-only office admin test is restricted to the local PGlite runner.';
  end if;
end;
$guard$;

create temporary table office_test_results (
  test_name text primary key,
  passed boolean not null
);

grant select, insert on office_test_results to authenticated;

insert into auth.users (id, email) values
  ('70000000-0000-0000-0000-000000000001', 'office-manager@example.test'),
  ('70000000-0000-0000-0000-000000000002', 'office-employee@example.test'),
  ('70000000-0000-0000-0000-000000000003', 'office-other@example.test'),
  ('70000000-0000-0000-0000-000000000004', 'office-client@example.test');

insert into public.profiles (id, email, role, status) values
  ('70000000-0000-0000-0000-000000000001', 'office-manager@example.test', 'manager', 'active'),
  ('70000000-0000-0000-0000-000000000002', 'office-employee@example.test', 'employee', 'active'),
  ('70000000-0000-0000-0000-000000000003', 'office-other@example.test', 'employee', 'active'),
  ('70000000-0000-0000-0000-000000000004', 'office-client@example.test', 'client', 'active');

-- Manager schedules a meeting and invites attendees.
select set_config('request.jwt.claim.sub', '70000000-0000-0000-0000-000000000001', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"70000000-0000-0000-0000-000000000001"}', false);
set role authenticated;

insert into public.office_meetings (title, starts_at, ends_at, location)
values (
  'Weekly sync',
  '2026-02-02 10:00+00',
  '2026-02-02 11:00+00',
  'Room 4'
);

insert into office_test_results (test_name, passed)
select
  'Staff can schedule a meeting as organizer',
  exists (
    select 1 from public.office_meetings
    where title = 'Weekly sync'
      and organizer_id = '70000000-0000-0000-0000-000000000001'
      and created_by = '70000000-0000-0000-0000-000000000001'
      and status = 'scheduled'
  );

do $$
begin
  begin
    insert into public.office_meetings (
      title, starts_at, ends_at, organizer_id, created_by
    ) values (
      'Impersonated',
      '2026-02-03 10:00+00',
      '2026-02-03 11:00+00',
      '70000000-0000-0000-0000-000000000002',
      '70000000-0000-0000-0000-000000000001'
    );
    insert into office_test_results (test_name, passed)
    values ('Cannot schedule for another organizer', false);
  exception when others then
    insert into office_test_results (test_name, passed)
    values ('Cannot schedule for another organizer', true);
  end;

  begin
    insert into public.office_meetings (title, starts_at, ends_at)
    values ('Bad times', '2026-02-03 11:00+00', '2026-02-03 10:00+00');
    insert into office_test_results (test_name, passed)
    values ('Meeting end must be after start', false);
  exception when others then
    insert into office_test_results (test_name, passed)
    values ('Meeting end must be after start', true);
  end;
end;
$$;

insert into public.office_meeting_attendees (meeting_id, profile_id)
select id, '70000000-0000-0000-0000-000000000002'
from public.office_meetings where title = 'Weekly sync';

insert into public.office_meeting_attendees (meeting_id, profile_id)
select id, '70000000-0000-0000-0000-000000000003'
from public.office_meetings where title = 'Weekly sync';

insert into office_test_results (test_name, passed)
select
  'Organizer can invite attendees',
  (select count(*) from public.office_meeting_attendees a
   join public.office_meetings m on m.id = a.meeting_id
   where m.title = 'Weekly sync') = 2;

-- Employee RSVPs.
reset role;
select set_config('request.jwt.claim.sub', '70000000-0000-0000-0000-000000000002', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"70000000-0000-0000-0000-000000000002"}', false);
set role authenticated;

update public.office_meeting_attendees
set rsvp = 'accepted'
where profile_id = '70000000-0000-0000-0000-000000000002';

insert into office_test_results (test_name, passed)
select
  'Attendee can RSVP to own invitation',
  exists (
    select 1 from public.office_meeting_attendees
    where profile_id = '70000000-0000-0000-0000-000000000002'
      and rsvp = 'accepted'
  );

update public.office_meeting_attendees
set rsvp = 'declined'
where profile_id = '70000000-0000-0000-0000-000000000003';

insert into office_test_results (test_name, passed)
select
  'Cannot RSVP for another attendee',
  exists (
    select 1 from public.office_meeting_attendees
    where profile_id = '70000000-0000-0000-0000-000000000003'
      and rsvp = 'pending'
  );

do $$
begin
  begin
    insert into public.office_meeting_attendees (meeting_id, profile_id)
    select m.id, '70000000-0000-0000-0000-000000000002'
    from public.office_meetings m where m.title = 'Weekly sync';
    insert into office_test_results (test_name, passed)
    values ('Duplicate attendee rejected', false);
  exception when others then
    insert into office_test_results (test_name, passed)
    values ('Duplicate attendee rejected', true);
  end;
end;
$$;

-- Organizer cancels the meeting; details freeze for non-HR.
reset role;
select set_config('request.jwt.claim.sub', '70000000-0000-0000-0000-000000000001', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"70000000-0000-0000-0000-000000000001"}', false);
set role authenticated;

update public.office_meetings set status = 'cancelled'
where title = 'Weekly sync';

insert into office_test_results (test_name, passed)
select
  'Organizer can cancel own meeting',
  exists (
    select 1 from public.office_meetings
    where title = 'Weekly sync' and status = 'cancelled'
  );

reset role;
select set_config('request.jwt.claim.sub', '70000000-0000-0000-0000-000000000002', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"70000000-0000-0000-0000-000000000002"}', false);
set role authenticated;

do $$
begin
  begin
    update public.office_meeting_attendees set rsvp = 'declined'
    where profile_id = '70000000-0000-0000-0000-000000000002';
    insert into office_test_results (test_name, passed)
    values ('RSVP frozen after cancellation', false);
  exception when others then
    insert into office_test_results (test_name, passed)
    values ('RSVP frozen after cancellation', true);
  end;
end;
$$;

-- Assets: manager creates and assigns; employee reads but cannot write.
reset role;
select set_config('request.jwt.claim.sub', '70000000-0000-0000-0000-000000000001', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"70000000-0000-0000-0000-000000000001"}', false);
set role authenticated;

insert into public.office_assets (name, category, serial_number, status, assigned_to)
values (
  'MacBook Pro 14', 'device', 'C02TEST123', 'assigned',
  '70000000-0000-0000-0000-000000000002'
);

insert into office_test_results (test_name, passed)
select
  'Manager can register and assign an asset',
  exists (
    select 1 from public.office_assets
    where name = 'MacBook Pro 14'
      and status = 'assigned'
      and assigned_to = '70000000-0000-0000-0000-000000000002'
  );

do $$
begin
  begin
    insert into public.office_assets (name, status, assigned_to)
    values ('Orphan asset', 'assigned', null);
    insert into office_test_results (test_name, passed)
    values ('Assigned status requires assignee', false);
  exception when others then
    insert into office_test_results (test_name, passed)
    values ('Assigned status requires assignee', true);
  end;
end;
$$;

reset role;
select set_config('request.jwt.claim.sub', '70000000-0000-0000-0000-000000000002', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"70000000-0000-0000-0000-000000000002"}', false);
set role authenticated;

insert into office_test_results (test_name, passed)
select
  'Employee can read asset register',
  (select count(*) from public.office_assets) >= 1;

do $$
begin
  begin
    insert into public.office_assets (name)
    values ('Unauthorized asset');
    insert into office_test_results (test_name, passed)
    values ('Employee cannot create assets', false);
  exception when others then
    insert into office_test_results (test_name, passed)
    values ('Employee cannot create assets', true);
  end;
end;
$$;

-- Client sees nothing.
reset role;
select set_config('request.jwt.claim.sub', '70000000-0000-0000-0000-000000000004', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"70000000-0000-0000-0000-000000000004"}', false);
set role authenticated;

insert into office_test_results (test_name, passed)
select
  'Client sees no office admin data',
  (select count(*) from public.office_assets) = 0
  and (select count(*) from public.office_meetings) = 0
  and (select count(*) from public.office_meeting_attendees) = 0;

reset role;

insert into office_test_results (test_name, passed)
select
  'Office admin changes write audit events',
  exists (
    select 1 from public.audit_logs
    where action like 'office.%'
  );

insert into office_test_results (test_name, passed)
select
  'RLS enabled on office admin tables',
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.office_assets'::regclass)
  and (select relrowsecurity from pg_catalog.pg_class where oid = 'public.office_meetings'::regclass)
  and (select relrowsecurity from pg_catalog.pg_class where oid = 'public.office_meeting_attendees'::regclass);

select test_name, passed
from office_test_results
order by test_name;

rollback;
