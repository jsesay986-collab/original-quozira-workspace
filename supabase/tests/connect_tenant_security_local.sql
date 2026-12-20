begin;

do $guard$
begin
  if coalesce(current_setting('connect_core.local_only_test', true), '') <> 'on' then
    raise exception 'This rollback-only Connect test is restricted to the local PGlite runner.';
  end if;
end;
$guard$;

create temporary table connect_test_results (
  test_name text primary key,
  passed boolean not null
);
create temporary table connect_test_workspace_ids (
  client_a uuid not null,
  client_b uuid not null
);
create temporary table connect_test_internal_workspace_id (id uuid not null);
grant insert on connect_test_results to authenticated;
grant insert on connect_test_results to service_role;
grant select on connect_test_workspace_ids to authenticated;
grant select on connect_test_internal_workspace_id to authenticated;

insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'connect-admin@example.test'),
  ('10000000-0000-0000-0000-000000000002', 'agent-a@example.test'),
  ('10000000-0000-0000-0000-000000000003', 'agent-b@example.test'),
  ('10000000-0000-0000-0000-000000000004', 'unassigned@example.test');

insert into public.profiles (id, email, role, status) values
  ('10000000-0000-0000-0000-000000000001', 'connect-admin@example.test', 'admin', 'active'),
  ('10000000-0000-0000-0000-000000000002', 'agent-a@example.test', 'employee', 'active'),
  ('10000000-0000-0000-0000-000000000003', 'agent-b@example.test', 'employee', 'active'),
  ('10000000-0000-0000-0000-000000000004', 'unassigned@example.test', 'manager', 'active');

insert into public.clients (id, company_name) values
  ('20000000-0000-0000-0000-000000000001', 'Connect Client A'),
  ('20000000-0000-0000-0000-000000000002', 'Connect Client B');

insert into connect_test_workspace_ids (client_a, client_b)
values (
  (
    select id
    from public.connect_workspaces
    where client_id = '20000000-0000-0000-0000-000000000001'
  ),
  (
    select id
    from public.connect_workspaces
    where client_id = '20000000-0000-0000-0000-000000000002'
  )
);

insert into connect_test_internal_workspace_id (id)
select id
from public.connect_workspaces
where is_internal;

insert into public.connect_workspace_members (
  workspace_id, profile_id, member_role, capacity
)
select client_a, '10000000-0000-0000-0000-000000000002', 'agent', 2
from connect_test_workspace_ids;

insert into public.connect_workspace_members (
  workspace_id, profile_id, member_role, capacity
)
select client_b, '10000000-0000-0000-0000-000000000003', 'agent', 2
from connect_test_workspace_ids;

insert into public.connect_conversations (
  id, workspace_id, channel, customer_name, status
)
select
  '30000000-0000-0000-0000-000000000001',
  workspace_ids.client_a,
  'website',
  'Visitor A',
  'waiting'
from connect_test_workspace_ids as workspace_ids;

insert into public.connect_conversations (
  id, workspace_id, channel, customer_name, status
)
select
  '30000000-0000-0000-0000-000000000002',
  workspace_ids.client_b,
  'website',
  'Visitor B',
  'waiting'
from connect_test_workspace_ids as workspace_ids;

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"10000000-0000-0000-0000-000000000002"}', false);
set role authenticated;

insert into connect_test_results (test_name, passed)
select
  'Agent A sees only Client A conversations',
  count(*) = 1 and bool_and(customer_name = 'Visitor A')
from public.connect_conversations;

insert into connect_test_results (test_name, passed)
select
  'Agent A cannot access Client B workspace',
  not public.connect_can_access_workspace(workspace_ids.client_b)
from connect_test_workspace_ids as workspace_ids;

select public.connect_send_agent_message(
  '30000000-0000-0000-0000-000000000001',
  'A reply from the assigned workspace agent'
);

do $visitor_insert$
begin
  begin
    insert into public.connect_messages (
      workspace_id,
      conversation_id,
      sender_type,
      content
    )
    select
      conversation.workspace_id,
      conversation.id,
      'visitor',
      'Forged visitor message'
    from public.connect_conversations as conversation
    where conversation.id = '30000000-0000-0000-0000-000000000001';
    raise exception 'Authenticated staff unexpectedly inserted a visitor message';
  exception
    when insufficient_privilege then
      null;
  end;
end;
$visitor_insert$;

reset role;

insert into connect_test_results (test_name, passed)
values (
  'Agent reply RPC records a message and claims an unassigned conversation',
  exists (
    select 1
    from public.connect_messages as message
    join public.connect_conversations as conversation
      on conversation.id = message.conversation_id
    where message.conversation_id = '30000000-0000-0000-0000-000000000001'
      and message.sender_id = '10000000-0000-0000-0000-000000000002'
      and message.sender_type = 'agent'
      and conversation.assigned_to = '10000000-0000-0000-0000-000000000002'
      and conversation.status = 'open'
      and conversation.last_message_at is not null
  )
);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"10000000-0000-0000-0000-000000000001"}', false);
set role authenticated;
select public.connect_assign_conversation_to_self(
  '30000000-0000-0000-0000-000000000002'
);
select public.connect_send_agent_message(
  '30000000-0000-0000-0000-000000000002',
  'An administrator reply from another workspace'
);
reset role;

insert into connect_test_results (test_name, passed)
values (
  'Administrator can take over and reply across workspaces',
  exists (
    select 1
    from public.connect_conversations as conversation
    join public.connect_messages as message
      on message.conversation_id = conversation.id
    where conversation.id = '30000000-0000-0000-0000-000000000002'
      and conversation.assigned_to = '10000000-0000-0000-0000-000000000001'
      and message.sender_id = '10000000-0000-0000-0000-000000000001'
      and message.sender_type = 'agent'
      and message.content = 'An administrator reply from another workspace'
  )
);

insert into public.connect_messages (
  workspace_id, conversation_id, sender_type, content
)
select
  conversation.workspace_id,
  conversation.id,
  'visitor',
  'Please tell me more about your service.'
from public.connect_conversations as conversation
where conversation.id = '30000000-0000-0000-0000-000000000002';

insert into connect_test_results (test_name, passed)
values (
  'New visitor message notifies workspace agents and administrators',
  (
    select count(*) = 2
    from public.notifications
    where type = 'chat_message'
      and entity_id = '30000000-0000-0000-0000-000000000002'
  )
  and exists (
    select 1
    from public.notifications
    where recipient_id = '10000000-0000-0000-0000-000000000001'
      and type = 'chat_message'
      and entity_id = '30000000-0000-0000-0000-000000000002'
  )
  and exists (
    select 1
    from public.notifications
    where recipient_id = '10000000-0000-0000-0000-000000000003'
      and type = 'chat_message'
      and entity_id = '30000000-0000-0000-0000-000000000002'
  )
  and not exists (
    select 1
    from public.notifications
    where recipient_id = '10000000-0000-0000-0000-000000000002'
      and type = 'chat_message'
  )
);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000004', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"10000000-0000-0000-0000-000000000004"}', false);
set role authenticated;

insert into connect_test_results (test_name, passed)
select
  'Unassigned staff cannot view conversations',
  count(*) = 0
from public.connect_conversations;

reset role;

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', false);
select set_config('request.jwt.claims', '{"aal":"aal1","sub":"10000000-0000-0000-0000-000000000001"}', false);
set role authenticated;

do $widget_admin_insert$
begin
  begin
    insert into public.connect_widgets (workspace_id, name)
    select id, 'Should remain blocked'
    from connect_test_internal_workspace_id;
    raise exception 'Admin without AAL2 unexpectedly created a widget';
  exception
    when insufficient_privilege then
      null;
  end;
end;
$widget_admin_insert$;

do $workspace_member_admin_insert$
begin
  begin
    insert into public.connect_workspace_members (
      workspace_id, profile_id, member_role, created_by
    )
    select
      workspace_ids.client_a,
      '10000000-0000-0000-0000-000000000004',
      'agent',
      '10000000-0000-0000-0000-000000000001'
    from connect_test_workspace_ids as workspace_ids;
    raise exception 'Admin without AAL2 unexpectedly changed workspace membership';
  exception
    when insufficient_privilege then
      null;
  end;
end;
$workspace_member_admin_insert$;

insert into connect_test_results (test_name, passed)
select
  'Admin without AAL2 cannot view conversations',
  count(*) = 0
from public.connect_conversations;

reset role;

insert into connect_test_results (test_name, passed)
values
  (
    'Anonymous role cannot read conversations',
    not has_table_privilege('anon', 'public.connect_conversations', 'select')
  ),
  (
    'Widget and visitor records are tenant-linked',
    exists (
      select 1
      from pg_constraint
      where conrelid = 'public.connect_conversations'::regclass
        and contype = 'f'
        and conname = 'connect_conversations_workspace_id_widget_id_fkey'
    )
    and exists (
      select 1
      from pg_constraint
      where conrelid = 'public.connect_conversations'::regclass
        and contype = 'f'
        and conname = 'connect_conversations_workspace_id_visitor_id_fkey'
    )
  );

insert into connect_test_results (test_name, passed)
values (
  'Authenticated role cannot read private widget sessions',
  not has_table_privilege(
    'authenticated',
    'public.connect_widget_sessions',
    'select'
  )
),
(
  'Typing indicators are writable only by the server',
  not has_table_privilege(
    'anon',
    'public.connect_typing_indicators',
    'select'
  )
  and not has_table_privilege(
    'authenticated',
    'public.connect_typing_indicators',
    'select'
  )
  and has_table_privilege(
    'service_role',
    'public.connect_typing_indicators',
    'insert'
  )
),
(
  'Widget setup writes require MFA-protected RLS policies',
  has_column_privilege(
    'authenticated',
    'public.connect_widgets',
    'workspace_id',
    'insert'
  )
  and has_column_privilege(
    'authenticated',
    'public.connect_widgets',
    'active',
    'update'
  )
  and has_column_privilege(
    'authenticated',
    'public.connect_widgets',
    'active',
    'insert'
  )
  and not has_column_privilege(
    'authenticated',
    'public.connect_widgets',
    'workspace_id',
    'update'
  )
  and has_column_privilege(
    'authenticated',
    'public.connect_widget_domains',
    'domain',
    'insert'
  )
  and has_column_privilege(
    'authenticated',
    'public.connect_widget_domains',
    'active',
    'update'
  )
  and not has_column_privilege(
    'authenticated',
    'public.connect_widget_domains',
    'workspace_id',
    'update'
  )
),
(
  'Workspace membership changes require MFA-protected manager RLS',
  has_column_privilege(
    'authenticated',
    'public.connect_workspace_members',
    'workspace_id',
    'insert'
  )
  and has_column_privilege(
    'authenticated',
    'public.connect_workspace_members',
    'active',
    'update'
  )
  and has_table_privilege(
    'authenticated',
    'public.connect_workspace_members',
    'delete'
  )
),
(
  'Admin without AAL2 cannot add workspace agents',
  not exists (
    select 1
    from public.connect_workspace_members
    where workspace_id = (
      select client_a from connect_test_workspace_ids
    )
      and profile_id = '10000000-0000-0000-0000-000000000004'
  )
);

insert into connect_test_results (test_name, passed)
values (
  'Public widget rate limits are service-role only',
  has_function_privilege(
    'service_role',
    'public.connect_enforce_rate_limit(text,integer,integer)',
    'EXECUTE'
  )
  and not has_function_privilege(
    'authenticated',
    'public.connect_enforce_rate_limit(text,integer,integer)',
    'EXECUTE'
  )
);

insert into public.connect_rate_limit_windows (
  bucket_key, window_started_at, request_count, updated_at
)
values (
  'expired-connect-rate-limit-test',
  now() - interval '2 days',
  1,
  now() - interval '2 days'
);
set role service_role;
select public.connect_enforce_rate_limit('cleanup-connect-rate-limit-test', 2, 60);
reset role;

insert into connect_test_results (test_name, passed)
values (
  'Expired public rate-limit buckets are cleaned up',
  not exists (
    select 1
    from public.connect_rate_limit_windows
    where bucket_key = 'expired-connect-rate-limit-test'
  )
);

set role service_role;
insert into connect_test_results (test_name, passed)
values (
  'Rate limit counter blocks requests after configured limit',
  public.connect_enforce_rate_limit('local-connect-test', 2, 60)
  and public.connect_enforce_rate_limit('local-connect-test', 2, 60)
  and not public.connect_enforce_rate_limit('local-connect-test', 2, 60)
);
reset role;

select test_name, passed
from connect_test_results
order by test_name;

rollback;
