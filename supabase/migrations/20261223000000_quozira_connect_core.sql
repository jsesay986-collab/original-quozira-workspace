begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.clients') is null
    or to_regprocedure('public.is_staff()') is null
    or to_regprocedure('public.is_admin()') is null then
    raise exception 'Preflight failed: apply the workspace foundation and client migrations first.';
  end if;

  if to_regclass('public.connect_workspaces') is not null
    or to_regclass('public.connect_workspace_members') is not null
    or to_regclass('public.connect_widgets') is not null
    or to_regclass('public.connect_widget_domains') is not null
    or to_regclass('public.connect_visitors') is not null
    or to_regclass('public.connect_widget_sessions') is not null
    or to_regclass('public.connect_conversations') is not null
    or to_regclass('public.connect_messages') is not null
    or to_regclass('public.connect_assignments') is not null
    or to_regclass('public.connect_rate_limit_windows') is not null
    or to_regclass('public.connect_audit_logs') is not null then
    raise exception 'Preflight failed: Connect tables already exist; inspect migration state.';
  end if;
end;
$preflight$;

create table public.connect_workspaces (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients (id) on delete restrict,
  name text not null check (length(btrim(name)) between 1 and 160),
  is_internal boolean not null default false,
  active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (is_internal and client_id is null)
    or (not is_internal and client_id is not null)
  )
);

create unique index connect_workspaces_client_uidx
  on public.connect_workspaces (client_id)
  where client_id is not null;
create unique index connect_workspaces_internal_uidx
  on public.connect_workspaces (is_internal)
  where is_internal;

create table public.connect_workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.connect_workspaces (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete restrict,
  member_role text not null default 'agent'
    check (member_role in ('owner', 'supervisor', 'agent', 'viewer')),
  active boolean not null default true,
  capacity integer not null default 5 check (capacity between 0 and 100),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (workspace_id, profile_id)
);

create table public.connect_widgets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.connect_workspaces (id) on delete cascade,
  public_id uuid not null default gen_random_uuid() unique,
  name text not null check (length(btrim(name)) between 1 and 120),
  active boolean not null default false,
  public_config jsonb not null default '{}'::jsonb
    check (jsonb_typeof(public_config) = 'object'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id)
);

create table public.connect_widget_domains (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  widget_id uuid not null,
  domain text not null
    check (
      length(domain) between 1 and 253
      and domain = lower(domain)
      and domain !~ '[/@:?#]'
    ),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, widget_id)
    references public.connect_widgets (workspace_id, id) on delete cascade,
  unique (widget_id, domain)
);

create table public.connect_visitors (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.connect_workspaces (id) on delete cascade,
  visitor_key text not null check (length(visitor_key) between 16 and 160),
  full_name text,
  email text,
  phone text,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  initial_url text,
  referrer_url text,
  user_agent text,
  country_code text check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, visitor_key),
  unique (workspace_id, id)
);

create table public.connect_widget_sessions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  widget_id uuid not null,
  visitor_id uuid not null,
  token_hash text not null unique check (length(token_hash) = 64),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, widget_id)
    references public.connect_widgets (workspace_id, id) on delete cascade,
  foreign key (workspace_id, visitor_id)
    references public.connect_visitors (workspace_id, id) on delete cascade
);

create table public.connect_conversations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.connect_workspaces (id) on delete cascade,
  widget_id uuid,
  visitor_id uuid,
  channel text not null default 'website'
    check (channel in ('website', 'whatsapp', 'email', 'facebook', 'instagram', 'telegram')),
  status text not null default 'open'
    check (status in ('open', 'waiting', 'pending', 'resolved', 'archived')),
  ai_mode text not null default 'ai_first'
    check (ai_mode in ('ai_only', 'ai_first', 'human_only', 'paused')),
  priority smallint not null default 1 check (priority between 0 and 3),
  subject text check (subject is null or length(subject) <= 500),
  customer_name text check (customer_name is null or length(customer_name) <= 200),
  customer_email text check (customer_email is null or length(customer_email) <= 320),
  customer_phone text check (customer_phone is null or length(customer_phone) <= 40),
  assigned_to uuid references public.profiles (id) on delete set null,
  last_message_at timestamptz,
  last_message_preview text check (
    last_message_preview is null or length(last_message_preview) <= 240
  ),
  first_response_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (workspace_id, widget_id)
    references public.connect_widgets (workspace_id, id)
    on delete set null (widget_id),
  foreign key (workspace_id, visitor_id)
    references public.connect_visitors (workspace_id, id)
    on delete set null (visitor_id),
  unique (workspace_id, id)
);

create table public.connect_messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  conversation_id uuid not null,
  sender_type text not null
    check (sender_type in ('visitor', 'agent', 'assistant', 'system', 'internal_note')),
  sender_id uuid references public.profiles (id) on delete set null,
  content text not null check (length(btrim(content)) between 1 and 20000),
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (workspace_id, conversation_id)
    references public.connect_conversations (workspace_id, id) on delete cascade
);

create table public.connect_assignments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  conversation_id uuid not null,
  assigned_to uuid references public.profiles (id) on delete set null,
  assigned_by uuid references public.profiles (id) on delete set null,
  assigned_at timestamptz not null default now(),
  ended_at timestamptz,
  note text check (note is null or length(note) <= 1000),
  foreign key (workspace_id, conversation_id)
    references public.connect_conversations (workspace_id, id) on delete cascade
);

create table public.connect_audit_logs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.connect_workspaces (id) on delete set null,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null check (length(btrim(action)) between 1 and 120),
  entity_type text not null check (length(btrim(entity_type)) between 1 and 120),
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create table public.connect_rate_limit_windows (
  bucket_key text primary key check (length(bucket_key) between 1 and 256),
  window_started_at timestamptz not null default now(),
  request_count integer not null check (request_count > 0),
  updated_at timestamptz not null default now()
);

create index connect_workspace_members_profile_idx
  on public.connect_workspace_members (profile_id, workspace_id)
  where active;
create index connect_widgets_workspace_idx
  on public.connect_widgets (workspace_id, created_at desc);
create index connect_widget_domains_active_idx
  on public.connect_widget_domains (domain)
  where active;
create index connect_visitors_workspace_last_seen_idx
  on public.connect_visitors (workspace_id, last_seen_at desc);
create index connect_widget_sessions_expiry_idx
  on public.connect_widget_sessions (expires_at);
create index connect_conversations_workspace_status_activity_idx
  on public.connect_conversations (workspace_id, status, last_message_at desc);
create index connect_conversations_assignee_activity_idx
  on public.connect_conversations (assigned_to, last_message_at desc)
  where assigned_to is not null;
create index connect_messages_conversation_created_idx
  on public.connect_messages (workspace_id, conversation_id, created_at);
create index connect_assignments_conversation_idx
  on public.connect_assignments (workspace_id, conversation_id, assigned_at desc);
create unique index connect_assignments_one_active_idx
  on public.connect_assignments (workspace_id, conversation_id)
  where ended_at is null;
create index connect_audit_logs_workspace_created_idx
  on public.connect_audit_logs (workspace_id, created_at desc);

create function public.connect_can_access_workspace(target_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    ((select auth.jwt()) ->> 'aal') = 'aal2'
    and (
      (select public.is_admin())
      or (
        (select public.is_staff())
        and exists (
          select 1
          from public.connect_workspace_members as membership
          where membership.workspace_id = target_workspace_id
            and membership.profile_id = (select auth.uid())
            and membership.active
        )
      )
    );
$$;

create function public.connect_can_manage_workspace(target_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    ((select auth.jwt()) ->> 'aal') = 'aal2'
    and (
      (select public.is_admin())
      or exists (
        select 1
        from public.connect_workspace_members as membership
        where membership.workspace_id = target_workspace_id
          and membership.profile_id = (select auth.uid())
          and membership.active
          and membership.member_role in ('owner', 'supervisor')
      )
    );
$$;

create function public.connect_update_conversation_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.connect_conversations
     set last_message_at = new.created_at,
         last_message_preview = case
           when new.sender_type = 'internal_note' then last_message_preview
           else left(new.content, 240)
         end,
         updated_at = now()
   where id = new.conversation_id
     and workspace_id = new.workspace_id;
  return new;
end;
$$;

create function public.connect_guard_conversation_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assigned_to is not null
    and not exists (
      select 1
      from public.connect_workspace_members as membership
      where membership.workspace_id = new.workspace_id
        and membership.profile_id = new.assigned_to
        and membership.active
        and membership.member_role <> 'viewer'
    ) then
    raise exception 'The assigned agent must be an active member of this Connect workspace';
  end if;
  return new;
end;
$$;

create function public.connect_send_agent_message(
  target_conversation_id uuid,
  target_content text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.connect_conversations%rowtype;
  inserted_message_id uuid;
begin
  if ((select auth.jwt()) ->> 'aal') is distinct from 'aal2'
    or (select public.is_staff()) is not true then
    raise exception 'An authenticated staff session is required';
  end if;

  if target_content is null
    or length(btrim(target_content)) not between 1 and 4000 then
    raise exception 'Message text must be between 1 and 4000 characters';
  end if;

  select *
    into target
    from public.connect_conversations
   where id = target_conversation_id
   for update;

  if not found or not public.connect_can_access_workspace(target.workspace_id) then
    raise exception 'Conversation is unavailable';
  end if;

  if target.status in ('resolved', 'archived') then
    raise exception 'Reopen this conversation before replying';
  end if;

  if target.assigned_to is not null
    and target.assigned_to <> (select auth.uid())
    and not public.connect_can_manage_workspace(target.workspace_id) then
    raise exception 'This conversation is assigned to another agent';
  end if;

  insert into public.connect_messages (
    workspace_id,
    conversation_id,
    sender_type,
    sender_id,
    content
  )
  values (
    target.workspace_id,
    target.id,
    'agent',
    (select auth.uid()),
    btrim(target_content)
  )
  returning id into inserted_message_id;

  if target.assigned_to is null then
    insert into public.connect_assignments (
      workspace_id,
      conversation_id,
      assigned_to,
      assigned_by
    )
    values (
      target.workspace_id,
      target.id,
      (select auth.uid()),
      (select auth.uid())
    );
  end if;

  update public.connect_conversations
     set assigned_to = coalesce(assigned_to, (select auth.uid())),
         status = 'open',
         first_response_at = coalesce(first_response_at, now()),
         resolved_at = null
   where id = target.id;

  insert into public.connect_audit_logs (
    workspace_id, actor_id, action, entity_type, entity_id
  )
  values (
    target.workspace_id,
    (select auth.uid()),
    'conversation.message_sent',
    'connect_conversation',
    target.id
  );

  return inserted_message_id;
end;
$$;

create function public.connect_assign_conversation_to_self(
  target_conversation_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.connect_conversations%rowtype;
  member_capacity integer;
  active_assignment_count integer;
begin
  if ((select auth.jwt()) ->> 'aal') is distinct from 'aal2'
    or (select public.is_staff()) is not true then
    raise exception 'An authenticated staff session is required';
  end if;

  select *
    into target
    from public.connect_conversations
   where id = target_conversation_id
   for update;

  if not found or not public.connect_can_access_workspace(target.workspace_id) then
    raise exception 'Conversation is unavailable';
  end if;

  if target.status in ('resolved', 'archived') then
    raise exception 'Only active conversations can be assigned';
  end if;

  if target.assigned_to = (select auth.uid()) then
    return true;
  end if;

  if target.assigned_to is not null
    and not public.connect_can_manage_workspace(target.workspace_id) then
    raise exception 'This conversation is already assigned to another agent';
  end if;

  if not public.is_admin() then
    select membership.capacity
      into member_capacity
      from public.connect_workspace_members as membership
     where membership.workspace_id = target.workspace_id
       and membership.profile_id = (select auth.uid())
       and membership.active
       and membership.member_role <> 'viewer';

    if not found then
      raise exception 'An active agent membership is required';
    end if;

    select count(*)
      into active_assignment_count
      from public.connect_conversations as conversation
     where conversation.workspace_id = target.workspace_id
       and conversation.assigned_to = (select auth.uid())
       and conversation.status in ('open', 'waiting', 'pending');

    if active_assignment_count >= member_capacity then
      raise exception 'Your active conversation capacity has been reached';
    end if;
  end if;

  update public.connect_assignments
     set ended_at = now()
   where workspace_id = target.workspace_id
     and conversation_id = target.id
     and ended_at is null;

  insert into public.connect_assignments (
    workspace_id,
    conversation_id,
    assigned_to,
    assigned_by
  )
  values (
    target.workspace_id,
    target.id,
    (select auth.uid()),
    (select auth.uid())
  );

  update public.connect_conversations
     set assigned_to = (select auth.uid())
   where id = target.id;

  insert into public.connect_audit_logs (
    workspace_id, actor_id, action, entity_type, entity_id
  )
  values (
    target.workspace_id,
    (select auth.uid()),
    'conversation.assigned',
    'connect_conversation',
    target.id
  );

  return true;
end;
$$;

create function public.connect_set_conversation_status(
  target_conversation_id uuid,
  target_status text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.connect_conversations%rowtype;
begin
  if ((select auth.jwt()) ->> 'aal') is distinct from 'aal2'
    or (select public.is_staff()) is not true then
    raise exception 'An authenticated staff session is required';
  end if;

  if target_status not in ('open', 'resolved') then
    raise exception 'Unsupported conversation status';
  end if;

  select *
    into target
    from public.connect_conversations
   where id = target_conversation_id
   for update;

  if not found or not public.connect_can_access_workspace(target.workspace_id) then
    raise exception 'Conversation is unavailable';
  end if;

  if target.assigned_to is not null
    and target.assigned_to <> (select auth.uid())
    and not public.connect_can_manage_workspace(target.workspace_id) then
    raise exception 'This conversation is assigned to another agent';
  end if;

  update public.connect_conversations
     set status = target_status,
         resolved_at = case
           when target_status = 'resolved' then now()
           else null
         end
   where id = target.id;

  insert into public.connect_audit_logs (
    workspace_id, actor_id, action, entity_type, entity_id,
    metadata
  )
  values (
    target.workspace_id,
    (select auth.uid()),
    case
      when target_status = 'resolved' then 'conversation.resolved'
      else 'conversation.reopened'
    end,
    'connect_conversation',
    target.id,
    jsonb_build_object('previous_status', target.status, 'status', target_status)
  );

  return true;
end;
$$;

create function public.connect_enforce_rate_limit(
  target_bucket_key text,
  target_limit integer,
  target_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_count integer;
begin
  if target_bucket_key is null
    or length(target_bucket_key) not between 1 and 256
    or target_limit not between 1 and 1000
    or target_window_seconds not between 1 and 86400 then
    raise exception 'Invalid rate limit parameters';
  end if;

  insert into public.connect_rate_limit_windows (
    bucket_key, window_started_at, request_count, updated_at
  )
  values (target_bucket_key, now(), 1, now())
  on conflict (bucket_key) do update
    set request_count = case
          when public.connect_rate_limit_windows.window_started_at
            <= now() - make_interval(secs => target_window_seconds)
          then 1
          else public.connect_rate_limit_windows.request_count + 1
        end,
        window_started_at = case
          when public.connect_rate_limit_windows.window_started_at
            <= now() - make_interval(secs => target_window_seconds)
          then now()
          else public.connect_rate_limit_windows.window_started_at
        end,
        updated_at = now()
  returning request_count into updated_count;

  return updated_count <= target_limit;
end;
$$;

create function public.connect_create_workspace_for_client()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.connect_workspaces (client_id, name, is_internal)
  values (new.id, new.company_name, false)
  on conflict do nothing;
  return new;
end;
$$;

create trigger connect_workspaces_set_updated_at
before update on public.connect_workspaces
for each row execute function public.set_updated_at();

create trigger connect_widgets_set_updated_at
before update on public.connect_widgets
for each row execute function public.set_updated_at();

create trigger connect_visitors_set_updated_at
before update on public.connect_visitors
for each row execute function public.set_updated_at();

create trigger connect_conversations_set_updated_at
before update on public.connect_conversations
for each row execute function public.set_updated_at();

create trigger connect_messages_set_updated_at
before update on public.connect_messages
for each row execute function public.set_updated_at();

create trigger connect_messages_touch_conversation
after insert on public.connect_messages
for each row execute function public.connect_update_conversation_activity();

create trigger connect_conversations_validate_assignee
before insert or update of assigned_to on public.connect_conversations
for each row execute function public.connect_guard_conversation_assignment();

create trigger connect_clients_create_workspace
after insert on public.clients
for each row execute function public.connect_create_workspace_for_client();

insert into public.connect_workspaces (client_id, name, is_internal)
select client.id, client.company_name, false
from public.clients as client
on conflict do nothing;

insert into public.connect_workspaces (name, is_internal)
values ('Quozira Support', true)
on conflict do nothing;

alter table public.connect_workspaces enable row level security;
alter table public.connect_workspace_members enable row level security;
alter table public.connect_widgets enable row level security;
alter table public.connect_widget_domains enable row level security;
alter table public.connect_visitors enable row level security;
alter table public.connect_widget_sessions enable row level security;
alter table public.connect_conversations enable row level security;
alter table public.connect_messages enable row level security;
alter table public.connect_assignments enable row level security;
alter table public.connect_audit_logs enable row level security;
alter table public.connect_rate_limit_windows enable row level security;

revoke all on table
  public.connect_workspaces,
  public.connect_workspace_members,
  public.connect_widgets,
  public.connect_widget_domains,
  public.connect_visitors,
  public.connect_widget_sessions,
  public.connect_conversations,
  public.connect_messages,
  public.connect_assignments,
  public.connect_audit_logs,
  public.connect_rate_limit_windows
  from public, anon, authenticated, service_role;

grant select on table
  public.connect_workspaces,
  public.connect_workspace_members,
  public.connect_widgets,
  public.connect_widget_domains,
  public.connect_visitors,
  public.connect_conversations,
  public.connect_messages,
  public.connect_assignments,
  public.connect_audit_logs
  to authenticated;
grant update (status, assigned_to, priority, resolved_at)
  on public.connect_conversations to authenticated;
grant insert on public.connect_messages to authenticated;
grant all on table
  public.connect_workspaces,
  public.connect_workspace_members,
  public.connect_widgets,
  public.connect_widget_domains,
  public.connect_visitors,
  public.connect_widget_sessions,
  public.connect_conversations,
  public.connect_messages,
  public.connect_assignments,
  public.connect_audit_logs,
  public.connect_rate_limit_windows
  to service_role;

create policy connect_workspaces_select_member
  on public.connect_workspaces for select to authenticated
  using ((select public.connect_can_access_workspace(id)));
create policy connect_workspaces_manage
  on public.connect_workspaces for all to authenticated
  using ((select public.connect_can_manage_workspace(id)))
  with check ((select public.connect_can_manage_workspace(id)));

create policy connect_members_select_member
  on public.connect_workspace_members for select to authenticated
  using (
    ((select auth.jwt()) ->> 'aal') = 'aal2'
    and (
      profile_id = (select auth.uid())
      or (select public.connect_can_access_workspace(workspace_id))
    )
  );
create policy connect_members_manage
  on public.connect_workspace_members for all to authenticated
  using ((select public.connect_can_manage_workspace(workspace_id)))
  with check ((select public.connect_can_manage_workspace(workspace_id)));

create policy connect_widgets_select_member
  on public.connect_widgets for select to authenticated
  using ((select public.connect_can_access_workspace(workspace_id)));
create policy connect_widgets_manage
  on public.connect_widgets for all to authenticated
  using ((select public.connect_can_manage_workspace(workspace_id)))
  with check ((select public.connect_can_manage_workspace(workspace_id)));

create policy connect_widget_domains_select_member
  on public.connect_widget_domains for select to authenticated
  using ((select public.connect_can_access_workspace(workspace_id)));
create policy connect_widget_domains_manage
  on public.connect_widget_domains for all to authenticated
  using ((select public.connect_can_manage_workspace(workspace_id)))
  with check ((select public.connect_can_manage_workspace(workspace_id)));

create policy connect_visitors_select_member
  on public.connect_visitors for select to authenticated
  using ((select public.connect_can_access_workspace(workspace_id)));

create policy connect_conversations_select_member
  on public.connect_conversations for select to authenticated
  using ((select public.connect_can_access_workspace(workspace_id)));
create policy connect_conversations_update_member
  on public.connect_conversations for update to authenticated
  using ((select public.connect_can_access_workspace(workspace_id)))
  with check ((select public.connect_can_access_workspace(workspace_id)));

create policy connect_messages_select_member
  on public.connect_messages for select to authenticated
  using ((select public.connect_can_access_workspace(workspace_id)));
create policy connect_messages_insert_agent
  on public.connect_messages for insert to authenticated
  with check (
    sender_type in ('agent', 'internal_note')
    and sender_id = (select auth.uid())
    and (select public.connect_can_access_workspace(workspace_id))
  );

create policy connect_assignments_select_member
  on public.connect_assignments for select to authenticated
  using ((select public.connect_can_access_workspace(workspace_id)));
create policy connect_assignments_insert_manager
  on public.connect_assignments for insert to authenticated
  with check (
    assigned_by = (select auth.uid())
    and (select public.connect_can_manage_workspace(workspace_id))
  );

create policy connect_audit_logs_select_member
  on public.connect_audit_logs for select to authenticated
  using ((select public.connect_can_access_workspace(workspace_id)));

revoke all on function public.connect_can_access_workspace(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.connect_can_access_workspace(uuid) to authenticated;

revoke all on function public.connect_can_manage_workspace(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.connect_can_manage_workspace(uuid) to authenticated;

revoke all on function public.connect_update_conversation_activity()
  from public, anon, authenticated, service_role;

revoke all on function public.connect_guard_conversation_assignment()
  from public, anon, authenticated, service_role;

revoke all on function public.connect_send_agent_message(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.connect_send_agent_message(uuid, text)
  to authenticated;

revoke all on function public.connect_assign_conversation_to_self(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.connect_assign_conversation_to_self(uuid)
  to authenticated;

revoke all on function public.connect_set_conversation_status(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.connect_set_conversation_status(uuid, text)
  to authenticated;

revoke all on function public.connect_enforce_rate_limit(text, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.connect_enforce_rate_limit(text, integer, integer)
  to service_role;

revoke all on function public.connect_create_workspace_for_client()
  from public, anon, authenticated, service_role;

do $realtime$
declare
  table_name text;
begin
  if to_regclass('pg_catalog.pg_publication') is not null
    and exists (
      select 1
      from pg_catalog.pg_publication
      where pubname = 'supabase_realtime'
    ) then
    foreach table_name in array array['connect_conversations', 'connect_messages']
    loop
      if not exists (
        select 1
        from pg_catalog.pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = table_name
      ) then
        execute format(
          'alter publication supabase_realtime add table public.%I',
          table_name
        );
      end if;
    end loop;
  end if;
end;
$realtime$;

commit;
