create temporary table project_space_assertions (
  test_name text not null,
  passed boolean not null
);

begin;

select set_config('client_project_space.local_only_test', 'on', false);

insert into auth.users (id, email, aud, role, email_confirmed_at)
values (
  '00000000-0000-0000-0000-000000000801',
  'project-space-admin@example.invalid',
  'authenticated',
  'authenticated',
  now()
), (
  '00000000-0000-0000-0000-000000000806',
  'project-space-manager@example.invalid',
  'authenticated',
  'authenticated',
  now()
), (
  '00000000-0000-0000-0000-000000000807',
  'unassigned-manager@example.invalid',
  'authenticated',
  'authenticated',
  now()
);

insert into public.profiles (id, email, full_name, role, status)
values (
  '00000000-0000-0000-0000-000000000801',
  'project-space-admin@example.invalid',
  'Local Project Space Admin',
  'admin',
  'active'
), (
  '00000000-0000-0000-0000-000000000806',
  'project-space-manager@example.invalid',
  'Assigned Manager',
  'manager',
  'active'
), (
  '00000000-0000-0000-0000-000000000807',
  'unassigned-manager@example.invalid',
  'Unassigned Manager',
  'manager',
  'active'
);

insert into public.clients (id, company_name)
values (
  '00000000-0000-0000-0000-000000000802',
  'Local Project Space Client'
);

insert into public.projects (id, client_id, name, status)
values (
  '00000000-0000-0000-0000-000000000803',
  '00000000-0000-0000-0000-000000000802',
  '[TEST] Client Project Space',
  'active'
);

insert into public.staff_assignments (
  employee_id, client_id, assignment_role, assigned_by
)
values (
  '00000000-0000-0000-0000-000000000806',
  '00000000-0000-0000-0000-000000000802',
  'manager',
  '00000000-0000-0000-0000-000000000801'
);

insert into public.project_space_details (
  project_id, enabled, scope_included, scope_excluded
)
values (
  '00000000-0000-0000-0000-000000000803',
  true,
  'Website design and implementation',
  'Hosting after handover'
);

insert into public.project_space_stages (
  id, project_id, stage_key, status, sort_order
)
values (
  '00000000-0000-0000-0000-000000000804',
  '00000000-0000-0000-0000-000000000803',
  'planning',
  'awaiting_approval',
  1
);

insert into public.project_space_codes (
  id, project_id, code_hash, created_by, expires_at
)
values (
  '00000000-0000-0000-0000-000000000805',
  '00000000-0000-0000-0000-000000000803',
  repeat('a', 64),
  '00000000-0000-0000-0000-000000000801',
  now() + interval '30 days'
);

insert into project_space_assertions
select 'invalid_code_is_rejected', count(*) = 0
  from public.project_space_exchange_code(
    repeat('f', 64),
    repeat('1', 64),
    repeat('2', 64),
    86400
  );
insert into project_space_assertions
select 'failed_code_attempts_are_rate_limited', count(*) = 0
  from public.project_space_exchange_code(
    repeat('f', 64),
    repeat('1', 64),
    repeat('3', 64),
    86400
  );
select count(*) = 0
  from public.project_space_exchange_code(
    repeat('f', 64),
    repeat('1', 64),
    repeat('6', 64),
    86400
  );
select count(*) = 0
  from public.project_space_exchange_code(
    repeat('f', 64),
    repeat('1', 64),
    repeat('7', 64),
    86400
  );
select count(*) = 0
  from public.project_space_exchange_code(
    repeat('f', 64),
    repeat('1', 64),
    repeat('8', 64),
    86400
  );
insert into project_space_assertions
select 'sixth_attempt_is_blocked', count(*) = 0
  from public.project_space_exchange_code(
    repeat('a', 64),
    repeat('1', 64),
    repeat('4', 64),
    86400
  );

create temporary table project_space_test_session as
select *
  from public.project_space_exchange_code(
    repeat('a', 64),
    repeat('5', 64),
    repeat('b', 64),
    86400
  );

insert into project_space_assertions
select 'session_is_bound_to_its_project',
  project_id = '00000000-0000-0000-0000-000000000803'::uuid
  from project_space_test_session;
insert into project_space_assertions
select 'live_session_is_accepted', exists (
  select 1
    from public.project_space_session_project(repeat('b', 64)) as session
   where session.project_id = '00000000-0000-0000-0000-000000000803'::uuid
);
create temporary table project_space_test_thread as
select public.project_space_create_thread(
  repeat('b', 64),
  'change_request',
  'Adjust the footer',
  'Please add the contact information to the footer.'
) as thread_id;
insert into project_space_assertions
select 'client_thread_is_created',
  exists (
    select 1
      from public.project_space_threads as thread
      join public.project_space_messages as message
        on message.thread_id = thread.id
     where thread.id = (select thread_id from project_space_test_thread)
       and thread.project_id = '00000000-0000-0000-0000-000000000803'
       and thread.thread_type = 'change_request'
       and not message.is_internal
  );
do $test$
declare
  rejected boolean := false;
begin
  begin
    insert into public.project_space_messages (
      thread_id, body, is_internal, created_by_session_id
    ) values (
      (select thread_id from project_space_test_thread),
      'internal content',
      true,
      (select id from public.project_space_sessions where token_hash = repeat('b', 64))
    );
  exception when check_violation then
    rejected := true;
  end;
  insert into project_space_assertions
  values ('client_cannot_add_internal_note', rejected);
end;
$test$;
insert into project_space_assertions
select 'awaiting_stage_can_be_approved', public.project_space_approve_stage(
  repeat('b', 64),
  '00000000-0000-0000-0000-000000000804',
  'Client contact'
) ;
insert into project_space_assertions
select 'approval_is_attributed',
  status = 'approved'
  and approved_by_name = 'Client contact'
  and approved_by_session_id is not null
  from public.project_space_stages
 where id = '00000000-0000-0000-0000-000000000804';
insert into project_space_assertions
select 'stage_cannot_be_approved_twice', not public.project_space_approve_stage(
  repeat('b', 64),
  '00000000-0000-0000-0000-000000000804',
  'Client contact'
) ;

insert into project_space_assertions
select 'assigned_manager_can_update_stage',
  public.project_space_admin_update_stage(
    '00000000-0000-0000-0000-000000000806',
    '00000000-0000-0000-0000-000000000804',
    'in_progress',
    'Manager update.'
  );
do $test$
declare
  rejected boolean := false;
begin
  begin
    perform public.project_space_admin_save_details(
      '00000000-0000-0000-0000-000000000807',
      '00000000-0000-0000-0000-000000000803',
      true,
      '',
      '',
      null
    );
  exception when raise_exception then
    rejected := sqlerrm = 'An active project manager or administrator is required';
  end;
  insert into project_space_assertions
  values ('unassigned_manager_cannot_manage_project_space', rejected);
end;
$test$;

insert into project_space_assertions
select 'admin_can_update_stage',
  public.project_space_admin_update_stage(
    '00000000-0000-0000-0000-000000000801',
    '00000000-0000-0000-0000-000000000804',
    'in_progress',
    'The planning stage is being updated.'
  );
create temporary table project_space_staff_reply as
select public.project_space_admin_update_thread(
    '00000000-0000-0000-0000-000000000801',
    '00000000-0000-0000-0000-000000000803',
    (select thread_id from project_space_test_thread),
    'reviewing',
    'The team is reviewing this request.',
    false
  ) as updated;
insert into project_space_assertions
select 'admin_can_reply_to_client_thread', updated
  from project_space_staff_reply;
insert into project_space_assertions
select 'admin_reply_is_client_visible',
  exists (
    select 1
      from public.project_space_messages
     where thread_id = (select thread_id from project_space_test_thread)
       and body = 'The team is reviewing this request.'
       and not is_internal
  );
create temporary table project_space_staff_internal_note as
select public.project_space_admin_update_thread(
    '00000000-0000-0000-0000-000000000801',
    '00000000-0000-0000-0000-000000000803',
    (select thread_id from project_space_test_thread),
    null,
    'Internal planning note.',
    true
  ) as updated;
insert into project_space_assertions
select 'staff_internal_note_is_separate',
  updated and exists (
    select 1
      from public.project_space_messages
     where thread_id = (select thread_id from project_space_test_thread)
       and is_internal
  )
  from project_space_staff_internal_note;
insert into project_space_assertions
select 'logout_revokes_session',
  public.project_space_revoke_session(repeat('b', 64));

create temporary table project_space_second_session as
select *
  from public.project_space_exchange_code(
    repeat('a', 64),
    repeat('9', 64),
    repeat('d', 64),
    86400
  );
create temporary table project_space_code_revocation as
select public.project_space_admin_revoke_code(
    '00000000-0000-0000-0000-000000000801',
    '00000000-0000-0000-0000-000000000803',
    '00000000-0000-0000-0000-000000000805'
  ) as revoked;
insert into project_space_assertions
select 'code_revocation_invalidates_existing_sessions',
  revoked and not exists (
    select 1
      from public.project_space_session_project(repeat('d', 64))
  )
  from project_space_code_revocation;
insert into project_space_assertions
select 'revocation_rpc_found_code',
  revoked
  from project_space_code_revocation;
insert into project_space_assertions
select 'revoked_code_is_persisted',
  exists (
    select 1 from public.project_space_codes
     where id = '00000000-0000-0000-0000-000000000805'
       and revoked_at is not null
  );

create temporary table project_space_reissued_code as
select public.project_space_admin_issue_code(
  '00000000-0000-0000-0000-000000000801',
  '00000000-0000-0000-0000-000000000803',
  repeat('c', 64),
  now() + interval '30 days'
) as code_id;
insert into project_space_assertions
select 'admin_can_issue_new_code',
  exists (
    select 1
      from public.project_space_codes
     where id = (select code_id from project_space_reissued_code)
       and code_hash = repeat('c', 64)
       and revoked_at is null
  );
create temporary table project_space_reissued_session as
select *
  from public.project_space_exchange_code(
    repeat('c', 64),
    repeat('8', 64),
    repeat('e', 64),
    86400
  );
insert into project_space_assertions
select 'replacement_code_can_create_session',
  exists (
    select 1
      from project_space_reissued_session
     where project_id = '00000000-0000-0000-0000-000000000803'::uuid
  );

select public.project_space_admin_save_details(
  '00000000-0000-0000-0000-000000000801',
  '00000000-0000-0000-0000-000000000803',
  false,
  'Website design and implementation',
  'Hosting after handover',
  null
);
insert into project_space_assertions
select 'disabling_space_revokes_sessions',
  not exists (
    select 1
      from public.project_space_session_project(repeat('e', 64))
  )
  and exists (
    select 1
      from public.project_space_codes
     where id = (select code_id from project_space_reissued_code)
       and revoked_at is not null
  );
select public.project_space_admin_save_details(
  '00000000-0000-0000-0000-000000000801',
  '00000000-0000-0000-0000-000000000803',
  true,
  'Website design and implementation',
  'Hosting after handover',
  null
);
insert into project_space_assertions
select 're-enabling_does_not_restore_old_codes',
  not exists (
    select 1
      from public.project_space_session_project(repeat('e', 64))
  );

insert into project_space_assertions
select 'code_hashes_are_server_only',
  not has_table_privilege('anon', 'public.project_space_codes', 'select')
  and not has_table_privilege('authenticated', 'public.project_space_codes', 'select')
  and has_table_privilege('service_role', 'public.project_space_codes', 'select');
insert into project_space_assertions
select 'internal_messages_are_not_client_queryable',
  not has_table_privilege('anon', 'public.project_space_messages', 'select')
  and not has_table_privilege('authenticated', 'public.project_space_messages', 'select')
;
insert into project_space_assertions
select 'code_exchange_is_server_only',
  not has_function_privilege(
    'anon',
    'public.project_space_exchange_code(text,text,text,integer)',
    'execute'
  )
  and not has_function_privilege(
    'authenticated',
    'public.project_space_exchange_code(text,text,text,integer)',
    'execute'
  )
  and not has_function_privilege(
    'anon',
    'public.project_space_admin_issue_code(uuid,uuid,text,timestamptz)',
    'execute'
  )
  and not has_function_privilege(
    'authenticated',
    'public.project_space_admin_issue_code(uuid,uuid,text,timestamptz)',
    'execute'
  )
  and has_function_privilege(
    'service_role',
    'public.project_space_exchange_code(text,text,text,integer)',
    'execute'
  )
  and has_function_privilege(
    'service_role',
    'public.project_space_admin_issue_code(uuid,uuid,text,timestamptz)',
    'execute'
  );
insert into project_space_assertions
select 'all_project_space_tables_have_rls', count(*) = 9
  from pg_catalog.pg_class as relation
  join pg_catalog.pg_namespace as namespace
    on namespace.oid = relation.relnamespace
 where namespace.nspname = 'public'
   and relation.relname in (
     'project_space_details',
     'project_space_sessions',
     'project_space_codes',
     'project_space_rate_limits',
     'project_space_stages',
     'project_space_threads',
     'project_space_messages',
     'project_space_files',
     'project_space_audit_events'
   )
   and relation.relrowsecurity;

select test_name, passed
  from project_space_assertions
 order by test_name;

rollback;
