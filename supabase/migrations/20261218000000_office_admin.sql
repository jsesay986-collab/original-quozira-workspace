begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.audit_logs') is null
    or to_regprocedure('public.current_user_role()') is null
    or to_regprocedure('public.is_admin()') is null
    or to_regprocedure('public.is_staff()') is null
    or to_regprocedure('public.can_manage_hr()') is null then
    raise exception
      'Preflight failed: apply the foundation, staff profile and HR migrations first.';
  end if;

  if to_regclass('public.office_assets') is not null
    or to_regclass('public.office_meetings') is not null
    or to_regclass('public.office_meeting_attendees') is not null then
    raise exception
      'Preflight failed: office admin objects already exist; inspect migration state.';
  end if;
end;
$preflight$;

create table public.office_assets (
  id uuid primary key default gen_random_uuid(),
  name text not null
    check (length(trim(name)) between 1 and 200),
  category text not null default 'equipment'
    check (category in ('equipment', 'furniture', 'vehicle', 'device', 'other')),
  serial_number text
    check (serial_number is null or length(serial_number) <= 120),
  status text not null default 'in_stock'
    check (status in ('in_stock', 'assigned', 'in_repair', 'retired')),
  assigned_to uuid
    references public.profiles (id) on delete restrict,
  purchase_date date,
  notes text
    check (notes is null or length(notes) <= 2000),
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    status <> 'assigned'
    or assigned_to is not null
  )
);

create unique index office_assets_serial_uidx
  on public.office_assets (lower(serial_number))
  where serial_number is not null;
create index office_assets_status_idx
  on public.office_assets (status);
create index office_assets_assigned_idx
  on public.office_assets (assigned_to)
  where assigned_to is not null;

create table public.office_meetings (
  id uuid primary key default gen_random_uuid(),
  title text not null
    check (length(trim(title)) between 1 and 200),
  description text
    check (description is null or length(description) <= 8000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  location text
    check (location is null or length(location) <= 300),
  meeting_link text
    check (meeting_link is null or length(meeting_link) <= 500),
  status text not null default 'scheduled'
    check (status in ('scheduled', 'completed', 'cancelled')),
  organizer_id uuid not null
    references public.profiles (id) on delete restrict,
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create index office_meetings_starts_idx
  on public.office_meetings (starts_at);
create index office_meetings_status_idx
  on public.office_meetings (status, starts_at);
create index office_meetings_organizer_idx
  on public.office_meetings (organizer_id);

create table public.office_meeting_attendees (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null
    references public.office_meetings (id) on delete cascade,
  profile_id uuid not null
    references public.profiles (id) on delete restrict,
  rsvp text not null default 'pending'
    check (rsvp in ('pending', 'accepted', 'declined')),
  note text
    check (note is null or length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (meeting_id, profile_id)
);

create index office_meeting_attendees_profile_idx
  on public.office_meeting_attendees (profile_id);
create index office_meeting_attendees_meeting_idx
  on public.office_meeting_attendees (meeting_id);

create function public.ensure_office_asset_assignee_is_staff()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_role public.app_role;
  target_status public.profile_status;
begin
  if new.assigned_to is null then
    return new;
  end if;

  select profile.role, profile.status
  into target_role, target_status
  from public.profiles as profile
  where profile.id = new.assigned_to;

  if not found
    or target_role not in (
      'super_admin'::public.app_role,
      'admin'::public.app_role,
      'manager'::public.app_role,
      'employee'::public.app_role,
      'accountant'::public.app_role
    )
    or target_status <> 'active'::public.profile_status then
    raise exception 'Assets can only be assigned to active staff profiles';
  end if;

  return new;
end;
$$;

create function public.stamp_office_creator()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.created_by := auth.uid();
    end if;
    if tg_table_name = 'office_meetings' then
      new.organizer_id := coalesce(new.organizer_id, auth.uid());
    end if;
    return new;
  end if;

  if new.created_by is distinct from old.created_by then
    raise exception 'Office admin creator is immutable';
  end if;

  if tg_table_name = 'office_meetings'
    and new.organizer_id is distinct from old.organizer_id
    and not public.can_manage_hr() then
    raise exception 'Only managers and admins can reassign meeting organizers';
  end if;

  return new;
end;
$$;

create function public.guard_office_meeting_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    return new;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'cancelled' then
      if old.status <> 'scheduled' then
        raise exception 'Only scheduled meetings can be cancelled';
      end if;
      if new.organizer_id is distinct from auth.uid()
        and not public.can_manage_hr() then
        raise exception 'Only the organizer or an admin can cancel a meeting';
      end if;
    elsif new.status = 'completed' then
      if old.status <> 'scheduled' then
        raise exception 'Only scheduled meetings can be completed';
      end if;
      if new.organizer_id is distinct from auth.uid()
        and not public.can_manage_hr() then
        raise exception 'Only the organizer or an admin can complete a meeting';
      end if;
    elsif new.status = 'scheduled' then
      if old.status <> 'cancelled' and not public.can_manage_hr() then
        raise exception 'Only managers and admins can reopen meetings';
      end if;
    end if;
  else
    if old.status in ('completed', 'cancelled')
      and (new.title is distinct from old.title
        or new.description is distinct from old.description
        or new.starts_at is distinct from old.starts_at
        or new.ends_at is distinct from old.ends_at
        or new.location is distinct from old.location
        or new.meeting_link is distinct from old.meeting_link)
      and not public.can_manage_hr() then
      raise exception 'Closed meetings can only be edited by managers and admins';
    end if;
  end if;

  return new;
end;
$$;

create function public.guard_office_attendee_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meeting_organizer uuid;
  meeting_status text;
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null
      and new.profile_id is distinct from auth.uid()
      and not exists (
        select 1 from public.office_meetings as meeting
        where meeting.id = new.meeting_id
          and meeting.organizer_id = auth.uid()
      )
      and not public.can_manage_hr() then
      raise exception 'You can only add yourself as an attendee';
    end if;
    return new;
  end if;

  select organizer_id, status
  into meeting_organizer, meeting_status
  from public.office_meetings
  where id = coalesce(new.meeting_id, old.meeting_id);

  if tg_op = 'DELETE' then
    if old.profile_id is distinct from auth.uid()
      and meeting_organizer is distinct from auth.uid()
      and not public.can_manage_hr() then
      raise exception 'Only the attendee, organizer, or an admin can remove attendees';
    end if;
    if meeting_status <> 'scheduled' and not public.can_manage_hr() then
      raise exception 'Attendees can only be changed on scheduled meetings';
    end if;
    return old;
  end if;

  new.profile_id := old.profile_id;
  new.meeting_id := old.meeting_id;

  if new.rsvp is distinct from old.rsvp then
    if new.profile_id is distinct from auth.uid()
      and meeting_organizer is distinct from auth.uid()
      and not public.can_manage_hr() then
      raise exception 'Only the attendee, organizer, or an admin can change RSVP';
      end if;
    if meeting_status <> 'scheduled' then
      raise exception 'RSVP can only be changed on scheduled meetings';
    end if;
  end if;

  return new;
end;
$$;

create function public.audit_office_admin_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_entity_id uuid;
begin
  if tg_op = 'DELETE' then
    v_old := to_jsonb(old);
    v_new := null;
    v_entity_id := old.id;
  elsif tg_op = 'INSERT' then
    v_old := null;
    v_new := to_jsonb(new);
    v_entity_id := new.id;
  else
    v_old := jsonb_build_object(
      'status', to_jsonb(old) ->> 'status',
      'rsvp', to_jsonb(old) ->> 'rsvp'
    );
    v_new := jsonb_build_object(
      'status', to_jsonb(new) ->> 'status',
      'rsvp', to_jsonb(new) ->> 'rsvp'
    );
    v_entity_id := new.id;
  end if;

  insert into public.audit_logs (
    actor_id, action, entity_type, entity_id, old_data, new_data
  )
  values (
    auth.uid(),
    'office.' || lower(tg_table_name),
    lower(tg_table_name),
    v_entity_id,
    v_old,
    v_new
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger office_assets_assignee_guard
before insert or update of assigned_to on public.office_assets
for each row
execute function public.ensure_office_asset_assignee_is_staff();

create trigger office_assets_creator_guard
before insert or update on public.office_assets
for each row
execute function public.stamp_office_creator();

create trigger office_meetings_creator_guard
before insert or update on public.office_meetings
for each row
execute function public.stamp_office_creator();

create trigger office_meetings_change_guard
before insert or update on public.office_meetings
for each row
execute function public.guard_office_meeting_change();

create trigger office_meeting_attendees_change_guard
before insert or update or delete on public.office_meeting_attendees
for each row
execute function public.guard_office_attendee_change();

create trigger office_assets_set_updated_at
before update on public.office_assets
for each row
execute function public.set_updated_at();
create trigger office_meetings_set_updated_at
before update on public.office_meetings
for each row
execute function public.set_updated_at();
create trigger office_meeting_attendees_set_updated_at
before update on public.office_meeting_attendees
for each row
execute function public.set_updated_at();

create trigger office_assets_audit
before insert or update or delete on public.office_assets
for each row
execute function public.audit_office_admin_change();
create trigger office_meetings_audit
before insert or update or delete on public.office_meetings
for each row
execute function public.audit_office_admin_change();
create trigger office_meeting_attendees_audit
before insert or update or delete on public.office_meeting_attendees
for each row
execute function public.audit_office_admin_change();

alter table public.office_assets enable row level security;
alter table public.office_meetings enable row level security;
alter table public.office_meeting_attendees enable row level security;

revoke all on table
  public.office_assets,
  public.office_meetings,
  public.office_meeting_attendees
  from public, anon, authenticated, service_role;

grant select, insert, update, delete on table
  public.office_assets,
  public.office_meetings,
  public.office_meeting_attendees
  to authenticated;

grant all on table
  public.office_assets,
  public.office_meetings,
  public.office_meeting_attendees
  to service_role;

create policy office_assets_select_staff
  on public.office_assets for select to authenticated
  using ((select public.is_staff()));

create policy office_assets_insert_hr
  on public.office_assets for insert to authenticated
  with check ((select public.can_manage_hr()));

create policy office_assets_update_hr
  on public.office_assets for update to authenticated
  using ((select public.can_manage_hr()))
  with check ((select public.can_manage_hr()));

create policy office_assets_delete_hr
  on public.office_assets for delete to authenticated
  using ((select public.can_manage_hr()));

create policy office_meetings_select_staff
  on public.office_meetings for select to authenticated
  using ((select public.is_staff()));

create policy office_meetings_insert_staff
  on public.office_meetings for insert to authenticated
  with check (
    (select public.is_staff())
    and organizer_id = (select auth.uid())
    and created_by = (select auth.uid())
  );

create policy office_meetings_update_organizer_or_hr
  on public.office_meetings for update to authenticated
  using (
    (select public.is_staff())
    and (organizer_id = (select auth.uid()) or (select public.can_manage_hr()))
  )
  with check (
    (select public.is_staff())
    and (organizer_id = (select auth.uid()) or (select public.can_manage_hr()))
  );

create policy office_meetings_delete_hr
  on public.office_meetings for delete to authenticated
  using ((select public.can_manage_hr()));

create policy office_meeting_attendees_select_staff
  on public.office_meeting_attendees for select to authenticated
  using ((select public.is_staff()));

create policy office_meeting_attendees_insert_self_or_org
  on public.office_meeting_attendees for insert to authenticated
  with check (
    (select public.is_staff())
    and (
      profile_id = (select auth.uid())
      or exists (
        select 1 from public.office_meetings as meeting
        where meeting.id = meeting_id
          and meeting.organizer_id = (select auth.uid())
      )
      or (select public.can_manage_hr())
    )
  );

create policy office_meeting_attendees_update_self_or_org
  on public.office_meeting_attendees for update to authenticated
  using (
    (select public.is_staff())
    and (
      profile_id = (select auth.uid())
      or exists (
        select 1 from public.office_meetings as meeting
        where meeting.id = meeting_id
          and meeting.organizer_id = (select auth.uid())
      )
      or (select public.can_manage_hr())
    )
  )
  with check (
    (select public.is_staff())
    and (
      profile_id = (select auth.uid())
      or exists (
        select 1 from public.office_meetings as meeting
        where meeting.id = meeting_id
          and meeting.organizer_id = (select auth.uid())
      )
      or (select public.can_manage_hr())
    )
  );

create policy office_meeting_attendees_delete_self_or_org
  on public.office_meeting_attendees for delete to authenticated
  using (
    (select public.is_staff())
    and (
      profile_id = (select auth.uid())
      or exists (
        select 1 from public.office_meetings as meeting
        where meeting.id = meeting_id
          and meeting.organizer_id = (select auth.uid())
      )
      or (select public.can_manage_hr())
    )
  );

revoke all on function public.ensure_office_asset_assignee_is_staff()
  from public, anon, authenticated, service_role;
revoke all on function public.stamp_office_creator()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_office_meeting_change()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_office_attendee_change()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_office_admin_change()
  from public, anon, authenticated, service_role;

commit;
