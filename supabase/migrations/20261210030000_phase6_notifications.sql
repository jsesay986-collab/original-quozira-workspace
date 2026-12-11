begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.tickets') is null
    or to_regclass('public.ticket_comments') is null
    or to_regclass('public.ticket_status_history') is null then
    raise exception 'Preflight failed: apply the foundation and Phase 5 migrations first.';
  end if;

  if to_regclass('public.notifications') is not null
    or to_regclass('public.notification_preferences') is not null
    or to_regclass('public.email_attempts') is not null then
    raise exception 'Preflight failed: notification objects already exist; inspect migration state.';
  end if;
end;
$preflight$;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in (
    'ticket_created',
    'ticket_updated',
    'ticket_comment',
    'work_request_created',
    'work_request_updated',
    'chat_message',
    'assignment'
  )),
  title text not null check (length(trim(title)) between 1 and 200),
  body text not null check (length(trim(body)) between 1 and 2000),
  entity_type text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_recipient_read_created_idx
  on public.notifications (recipient_id, read_at, created_at desc);

create table public.notification_preferences (
  recipient_id uuid primary key references public.profiles (id) on delete cascade,
  in_app_enabled boolean not null default true,
  email_enabled boolean not null default false,
  ticket_updates boolean not null default true,
  work_request_updates boolean not null default true,
  chat_messages boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger notification_preferences_set_updated_at
before update on public.notification_preferences
for each row
execute function public.set_updated_at();

create table public.email_attempts (
  id uuid primary key default gen_random_uuid(),
  recipient_email text not null check (length(trim(recipient_email)) between 3 and 320),
  template_type text not null check (template_type in (
    'ticket_created',
    'ticket_updated',
    'ticket_comment',
    'work_request_created',
    'work_request_updated',
    'chat_message',
    'test_email'
  )),
  subject text not null check (length(trim(subject)) between 1 and 300),
  status text not null check (status in ('not_configured', 'queued', 'sent', 'failed')),
  provider text not null default 'none',
  attempt_count integer not null default 1 check (attempt_count between 1 and 10),
  error_code text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index email_attempts_created_idx
  on public.email_attempts (created_at desc);

alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.email_attempts enable row level security;

revoke all on table public.notifications,
  public.notification_preferences,
  public.email_attempts
  from public, anon, authenticated, service_role;
grant select, update (read_at) on table public.notifications to authenticated;
grant select, insert, update on table public.notification_preferences to authenticated;
grant select on table public.email_attempts to authenticated;
grant all on table public.notifications,
  public.notification_preferences,
  public.email_attempts
  to service_role;

create policy notifications_select_own
  on public.notifications
  for select
  to authenticated
  using (recipient_id = (select auth.uid()));

create policy notifications_update_own
  on public.notifications
  for update
  to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

create policy notification_preferences_select_own
  on public.notification_preferences
  for select
  to authenticated
  using (recipient_id = (select auth.uid()));

create policy notification_preferences_insert_own
  on public.notification_preferences
  for insert
  to authenticated
  with check (recipient_id = (select auth.uid()));

create policy notification_preferences_update_own
  on public.notification_preferences
  for update
  to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

create policy email_attempts_admin_select
  on public.email_attempts
  for select
  to authenticated
  using ((select public.is_admin()));

create function public.create_in_app_notification(
  target_recipient_id uuid,
  notification_type text,
  notification_title text,
  notification_body text,
  notification_entity_type text,
  notification_entity_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if target_recipient_id is null then
    return;
  end if;

  if not exists (
    select 1
    from public.notification_preferences
    where recipient_id = target_recipient_id
      and in_app_enabled
  ) and exists (
    select 1
    from public.notification_preferences
    where recipient_id = target_recipient_id
  ) then
    return;
  end if;

  insert into public.notifications (
    recipient_id,
    type,
    title,
    body,
    entity_type,
    entity_id
  )
  values (
    target_recipient_id,
    notification_type,
    notification_title,
    notification_body,
    notification_entity_type,
    notification_entity_id
  );
end;
$$;

revoke all on function public.create_in_app_notification(
  uuid, text, text, text, text, uuid
) from public, anon, authenticated, service_role;

create function public.notify_ticket_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_recipient_id uuid;
begin
  for target_recipient_id in
    select profile.id
    from public.profiles as profile
    where profile.status = 'active'::public.profile_status
      and profile.role in (
        'super_admin'::public.app_role,
        'admin'::public.app_role
      )
  loop
    perform public.create_in_app_notification(
      target_recipient_id,
      'ticket_created',
      'New support ticket',
      left(coalesce(new.subject, 'Support ticket'), 200),
      'ticket',
      new.id
    );
  end loop;
  return new;
end;
$$;

create trigger tickets_notification
after insert on public.tickets
for each row
execute function public.notify_ticket_created();

create function public.notify_ticket_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ticket_row public.tickets%rowtype;
  target_recipient_id uuid;
begin
  select * into ticket_row
  from public.tickets
  where id = new.ticket_id;

  if ticket_row.assigned_to is not null
    and ticket_row.assigned_to <> new.author_id then
    target_recipient_id := ticket_row.assigned_to;
    perform public.create_in_app_notification(
      target_recipient_id,
      'ticket_comment',
      case when new.is_internal then 'Internal ticket note' else 'New ticket reply' end,
      'A reply was added to ' || left(ticket_row.subject, 160),
      'ticket',
      ticket_row.id
    );
  end if;

  if not new.is_internal and ticket_row.created_by <> new.author_id then
    perform public.create_in_app_notification(
      ticket_row.created_by,
      'ticket_comment',
      'New support ticket reply',
      'A reply was added to ' || left(ticket_row.subject, 160),
      'ticket',
      ticket_row.id
    );
  end if;

  return new;
end;
$$;

create trigger ticket_comments_notification
after insert on public.ticket_comments
for each row
execute function public.notify_ticket_comment();

create function public.notify_ticket_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    perform public.create_in_app_notification(
      new.created_by,
      'ticket_updated',
      'Support ticket updated',
      left(new.subject, 160) || ' is now ' || new.status,
      'ticket',
      new.id
    );
    if new.assigned_to is not null then
      perform public.create_in_app_notification(
        new.assigned_to,
        'ticket_updated',
        'Assigned ticket updated',
        left(new.subject, 160) || ' is now ' || new.status,
        'ticket',
        new.id
      );
    end if;
  end if;
  return new;
end;
$$;

create trigger tickets_notification_status
after update of status on public.tickets
for each row
execute function public.notify_ticket_status();

create function public.notify_work_request_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_recipient_id uuid;
begin
  for target_recipient_id in
    select profile.id
    from public.profiles as profile
    where profile.status = 'active'::public.profile_status
      and profile.role in (
        'super_admin'::public.app_role,
        'admin'::public.app_role,
        'manager'::public.app_role
      )
  loop
    perform public.create_in_app_notification(
      target_recipient_id,
      'work_request_created',
      'New work request',
      left(coalesce(new.title, 'Work request'), 200),
      'work_request',
      new.id
    );
  end loop;
  return new;
end;
$$;

do $work_request_guard$
begin
  if to_regclass('public.work_requests') is not null then
    execute '
      create trigger work_requests_notification
      after insert on public.work_requests
      for each row
      execute function public.notify_work_request_created()
    ';
  end if;
end;
$work_request_guard$;

revoke all on function public.notify_ticket_created()
  from public, anon, authenticated, service_role;
revoke all on function public.notify_ticket_comment()
  from public, anon, authenticated, service_role;
revoke all on function public.notify_ticket_status()
  from public, anon, authenticated, service_role;
revoke all on function public.notify_work_request_created()
  from public, anon, authenticated, service_role;

commit;
