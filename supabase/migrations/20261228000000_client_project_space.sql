begin;

do $preflight$
begin
  if to_regclass('public.projects') is null
    or to_regclass('public.profiles') is null
    or to_regclass('storage.buckets') is null
    or to_regclass('storage.objects') is null then
    raise exception
      'Preflight failed: apply the project, profile, and Supabase Storage schemas first.';
  end if;

  if to_regclass('public.project_space_details') is not null
    or exists (
      select 1 from storage.buckets
      where id = 'quozira-project-space-files'
    ) then
    raise exception
      'Preflight failed: project space schema already exists; inspect it before proceeding.';
  end if;
end;
$preflight$;

create table public.project_space_details (
  project_id uuid primary key
    references public.projects (id) on delete restrict,
  enabled boolean not null default false,
  scope_included text not null default ''
    check (length(scope_included) <= 12000),
  scope_excluded text not null default ''
    check (length(scope_excluded) <= 12000),
  preview_path text
    check (
      preview_path is null
      or (
        length(preview_path) between 1 and 500
        and preview_path !~ '(^|/)\.\.?(/|$)'
        and preview_path !~ '^[[:space:]]'
        and preview_path !~ '[[:space:]]$'
        and preview_path !~ '^[a-zA-Z][a-zA-Z0-9+.-]*:'
        and preview_path !~ '^//'
      )
    ),
  updated_by uuid references public.profiles (id) on delete restrict,
  updated_at timestamptz not null default now()
);

create table public.project_space_sessions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null
    references public.projects (id) on delete restrict,
  code_id uuid not null,
  token_hash text not null unique
    check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index project_space_sessions_project_idx
  on public.project_space_sessions (project_id, expires_at desc);

create table public.project_space_codes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null
    references public.projects (id) on delete restrict,
  code_hash text not null unique
    check (code_hash ~ '^[0-9a-f]{64}$'),
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz,
  check (expires_at > created_at)
);

alter table public.project_space_sessions
  add constraint project_space_sessions_code_fk
  foreign key (code_id)
  references public.project_space_codes (id) on delete restrict;

create index project_space_codes_project_idx
  on public.project_space_codes (project_id, created_at desc);

create table public.project_space_rate_limits (
  key_hash text primary key
    check (key_hash ~ '^[0-9a-f]{64}$'),
  attempts integer not null check (attempts between 1 and 5),
  window_started_at timestamptz not null,
  window_ends_at timestamptz not null
);

create index project_space_rate_limits_expiry_idx
  on public.project_space_rate_limits (window_ends_at);

create table public.project_space_stages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null
    references public.projects (id) on delete restrict,
  stage_key text not null
    check (stage_key in ('planning', 'design', 'development', 'testing', 'launch')),
  status text not null default 'not_started'
    check (status in ('not_started', 'in_progress', 'awaiting_approval', 'approved')),
  sort_order smallint not null check (sort_order between 1 and 5),
  summary text not null default ''
    check (length(summary) <= 4000),
  updated_by uuid references public.profiles (id) on delete restrict,
  updated_at timestamptz not null default now(),
  approved_at timestamptz,
  approved_by_session_id uuid
    references public.project_space_sessions (id) on delete restrict,
  approved_by_name text
    check (approved_by_name is null or length(trim(approved_by_name)) between 1 and 120),
  unique (project_id, stage_key),
  unique (project_id, sort_order),
  check (
    (status = 'approved')
    = (approved_at is not null and approved_by_session_id is not null)
  )
);

create index project_space_stages_project_order_idx
  on public.project_space_stages (project_id, sort_order);

create table public.project_space_threads (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null
    references public.projects (id) on delete restrict,
  thread_type text not null
    check (thread_type in ('comment', 'change_request')),
  title text not null check (length(trim(title)) between 1 and 200),
  status text not null default 'open'
    check (status in ('open', 'reviewing', 'accepted', 'declined', 'completed', 'closed')),
  created_by_session_id uuid
    references public.project_space_sessions (id) on delete restrict,
  created_by_staff_id uuid
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (created_by_session_id is not null)::integer
    + (created_by_staff_id is not null)::integer = 1
  )
);

create index project_space_threads_project_idx
  on public.project_space_threads (project_id, updated_at desc);

create table public.project_space_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null
    references public.project_space_threads (id) on delete restrict,
  body text not null check (length(trim(body)) between 1 and 8000),
  is_internal boolean not null default false,
  created_by_session_id uuid
    references public.project_space_sessions (id) on delete restrict,
  created_by_staff_id uuid
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  check (
    (created_by_session_id is not null)::integer
    + (created_by_staff_id is not null)::integer = 1
  ),
  check (created_by_session_id is null or not is_internal)
);

create index project_space_messages_thread_idx
  on public.project_space_messages (thread_id, created_at, id);

create table public.project_space_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null
    references public.projects (id) on delete restrict,
  storage_path text not null unique,
  original_filename text not null
    check (length(trim(original_filename)) between 1 and 255),
  content_type text not null
    check (content_type in ('application/pdf', 'image/jpeg', 'image/png')),
  size_bytes bigint not null check (size_bytes between 1 and 5242880),
  uploaded_by_session_id uuid
    references public.project_space_sessions (id) on delete restrict,
  uploaded_by_staff_id uuid
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  check (
    (uploaded_by_session_id is not null)::integer
    + (uploaded_by_staff_id is not null)::integer = 1
  )
);

create index project_space_files_project_idx
  on public.project_space_files (project_id, created_at desc);

create table public.project_space_audit_events (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null
    references public.projects (id) on delete restrict,
  actor_staff_id uuid references public.profiles (id) on delete restrict,
  actor_session_id uuid
    references public.project_space_sessions (id) on delete restrict,
  action text not null check (length(trim(action)) between 1 and 100),
  entity_type text not null check (length(trim(entity_type)) between 1 and 80),
  entity_id uuid,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now(),
  check (
    (actor_staff_id is not null)::integer
    + (actor_session_id is not null)::integer = 1
  )
);

create index project_space_audit_project_idx
  on public.project_space_audit_events (project_id, created_at desc);

create function public.project_space_require_project_manager(
  target_staff_id uuid,
  target_project_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
      from public.profiles as profile
     where profile.id = target_staff_id
       and profile.status = 'active'::public.profile_status
       and (
         profile.role in (
           'super_admin'::public.app_role,
           'admin'::public.app_role
         )
         or (
           profile.role = 'manager'::public.app_role
           and exists (
             select 1
               from public.projects as project
              where project.id = target_project_id
                and (
                  exists (
                    select 1
                      from public.staff_assignments as assignment
                     where assignment.client_id = project.client_id
                       and assignment.employee_id = target_staff_id
                       and assignment.assignment_role = 'manager'
                       and assignment.revoked_at is null
                  )
                  or exists (
                    select 1
                      from public.client_staff_details as client_details
                     where client_details.client_id = project.client_id
                       and client_details.account_manager_id = target_staff_id
                  )
                )
           )
         )
       )
  ) then
    raise exception 'An active project manager or administrator is required';
  end if;
end;
$$;

create function public.project_space_seed_stages(target_project_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.project_space_stages (
    project_id, stage_key, sort_order
  ) values
    (target_project_id, 'planning', 1),
    (target_project_id, 'design', 2),
    (target_project_id, 'development', 3),
    (target_project_id, 'testing', 4),
    (target_project_id, 'launch', 5)
  on conflict (project_id, stage_key) do nothing;
$$;

create function public.project_space_admin_save_details(
  target_staff_id uuid,
  target_project_id uuid,
  target_enabled boolean,
  target_scope_included text,
  target_scope_excluded text,
  target_preview_path text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_row public.project_space_details%rowtype;
  has_previous boolean;
  revoked_code_id uuid;
begin
  perform public.project_space_require_project_manager(
    target_staff_id, target_project_id
  );

  if pg_catalog.length(target_scope_included) > 12000
    or pg_catalog.length(target_scope_excluded) > 12000
    or (
      target_preview_path is not null
      and (
        pg_catalog.length(target_preview_path) not between 1 and 500
        or target_preview_path !~ '^/[A-Za-z0-9._~/-]+$'
        or target_preview_path ~ '(^|/)\.\.?(/|$)'
      )
    ) then
    raise exception 'Invalid project space settings';
  end if;

  select details.*
    into previous_row
    from public.project_space_details as details
   where details.project_id = target_project_id
   for update;
  has_previous := found;

  if has_previous then
    update public.project_space_details
       set enabled = target_enabled,
           scope_included = target_scope_included,
           scope_excluded = target_scope_excluded,
           preview_path = target_preview_path,
           updated_by = target_staff_id,
           updated_at = pg_catalog.now()
     where project_id = target_project_id;
  else
    insert into public.project_space_details (
      project_id, enabled, scope_included, scope_excluded, preview_path, updated_by
    ) values (
      target_project_id,
      target_enabled,
      target_scope_included,
      target_scope_excluded,
      target_preview_path,
      target_staff_id
    );
  end if;

  perform public.project_space_seed_stages(target_project_id);

  if not target_enabled then
    for revoked_code_id in
      update public.project_space_codes
         set revoked_at = pg_catalog.now()
       where project_id = target_project_id
         and revoked_at is null
      returning id
    loop
      update public.project_space_sessions
         set revoked_at = pg_catalog.now()
       where code_id = revoked_code_id
         and revoked_at is null;
      insert into public.project_space_audit_events (
        project_id, actor_staff_id, action, entity_type, entity_id
      ) values (
        target_project_id,
        target_staff_id,
        'access_code_revoked',
        'project_space_code',
        revoked_code_id
      );
    end loop;
  end if;

  insert into public.project_space_audit_events (
    project_id, actor_staff_id, action, entity_type, entity_id, old_data, new_data
  ) values (
    target_project_id,
    target_staff_id,
    'project_space_settings_updated',
    'project_space',
    target_project_id,
    case when has_previous then pg_catalog.jsonb_build_object(
      'enabled', previous_row.enabled,
      'scope_included', previous_row.scope_included,
      'scope_excluded', previous_row.scope_excluded
    ) else null end,
    pg_catalog.jsonb_build_object(
      'enabled', target_enabled,
      'scope_included', target_scope_included,
      'scope_excluded', target_scope_excluded
    )
  );
  return true;
end;
$$;

create function public.project_space_admin_issue_code(
  target_staff_id uuid,
  target_project_id uuid,
  target_code_hash text,
  target_expires_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_code_id uuid := gen_random_uuid();
begin
  perform public.project_space_require_project_manager(
    target_staff_id, target_project_id
  );
  if target_code_hash !~ '^[0-9a-f]{64}$'
    or target_expires_at <= pg_catalog.now()
    or target_expires_at > pg_catalog.now() + interval '90 days' then
    raise exception 'Invalid project space code parameters';
  end if;

  insert into public.project_space_details (project_id, enabled, updated_by)
  values (target_project_id, true, target_staff_id)
  on conflict (project_id) do update
    set enabled = true,
        updated_by = target_staff_id,
        updated_at = pg_catalog.now();

  perform public.project_space_seed_stages(target_project_id);

  update public.project_space_codes
     set revoked_at = pg_catalog.now()
   where project_id = target_project_id
     and revoked_at is null;

  insert into public.project_space_codes (
    id, project_id, code_hash, created_by, expires_at
  ) values (
    new_code_id,
    target_project_id,
    target_code_hash,
    target_staff_id,
    target_expires_at
  );

  insert into public.project_space_audit_events (
    project_id, actor_staff_id, action, entity_type, entity_id, new_data
  ) values (
    target_project_id,
    target_staff_id,
    'access_code_issued',
    'project_space_code',
    new_code_id,
    pg_catalog.jsonb_build_object('expires_at', target_expires_at)
  );

  return new_code_id;
end;
$$;

create function public.project_space_admin_revoke_code(
  target_staff_id uuid,
  target_project_id uuid,
  target_code_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed boolean;
begin
  update public.project_space_codes
     set revoked_at = pg_catalog.now()
   where id = target_code_id
     and project_id = target_project_id
     and revoked_at is null
   returning true into changed;

  if found then
    perform public.project_space_require_project_manager(
      target_staff_id, target_project_id
    );
  else
    return false;
  end if;

  if coalesce(changed, false) then
    update public.project_space_sessions
       set revoked_at = pg_catalog.now()
     where code_id = target_code_id
       and revoked_at is null;

    insert into public.project_space_audit_events (
      project_id, actor_staff_id, action, entity_type, entity_id
    ) values (
      target_project_id,
      target_staff_id,
      'access_code_revoked',
      'project_space_code',
      target_code_id
    );
  end if;
  return coalesce(changed, false);
end;
$$;

create function public.project_space_admin_update_stage(
  target_staff_id uuid,
  target_stage_id uuid,
  target_status text,
  target_summary text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_row public.project_space_stages%rowtype;
begin
  if target_status not in ('not_started', 'in_progress', 'awaiting_approval')
    or pg_catalog.length(target_summary) > 4000 then
    raise exception 'Invalid project stage update';
  end if;

  select stage.*
    into previous_row
    from public.project_space_stages as stage
   where stage.id = target_stage_id
   for update;
  if not found then return false; end if;
  perform public.project_space_require_project_manager(
    target_staff_id, previous_row.project_id
  );

  update public.project_space_stages
     set status = target_status,
         summary = target_summary,
         updated_by = target_staff_id,
         updated_at = pg_catalog.now(),
         approved_at = null,
         approved_by_session_id = null,
         approved_by_name = null
   where id = target_stage_id;

  insert into public.project_space_audit_events (
    project_id, actor_staff_id, action, entity_type, entity_id, old_data, new_data
  ) values (
    previous_row.project_id,
    target_staff_id,
    'project_stage_updated',
    'project_space_stage',
    target_stage_id,
    pg_catalog.jsonb_build_object('status', previous_row.status),
    pg_catalog.jsonb_build_object('status', target_status)
  );
  return true;
end;
$$;

create function public.project_space_admin_update_thread(
  target_staff_id uuid,
  target_project_id uuid,
  target_thread_id uuid,
  target_status text,
  target_body text,
  target_internal boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  thread_row public.project_space_threads%rowtype;
  normalized_body text := nullif(pg_catalog.btrim(target_body), '');
begin
  perform public.project_space_require_project_manager(
    target_staff_id, target_project_id
  );
  if target_status not in (
       'open', 'reviewing', 'accepted', 'declined', 'completed', 'closed'
     )
     or (
       normalized_body is not null
       and pg_catalog.length(normalized_body) > 8000
     )
     or (
       normalized_body is null
       and target_status is null
     ) then
    raise exception 'Invalid project thread update';
  end if;

  select thread.*
    into thread_row
    from public.project_space_threads as thread
   where thread.id = target_thread_id
     and thread.project_id = target_project_id
   for update;
  if not found then return false; end if;

  if target_status is not null then
    update public.project_space_threads
       set status = target_status,
           updated_at = pg_catalog.now()
     where id = target_thread_id;
  end if;

  if normalized_body is not null then
    insert into public.project_space_messages (
      thread_id, body, is_internal, created_by_staff_id
    ) values (
      target_thread_id, normalized_body, target_internal, target_staff_id
    );
  end if;

  insert into public.project_space_audit_events (
    project_id, actor_staff_id, action, entity_type, entity_id, old_data, new_data
  ) values (
    target_project_id,
    target_staff_id,
    'project_thread_updated',
    'project_space_thread',
    target_thread_id,
    pg_catalog.jsonb_build_object('status', thread_row.status),
    pg_catalog.jsonb_build_object(
      'status', coalesce(target_status, thread_row.status),
      'internal_note_added', normalized_body is not null and target_internal
    )
  );
  return true;
end;
$$;

create function public.project_space_exchange_code(
  target_code_hash text,
  target_rate_key_hash text,
  target_session_hash text,
  target_session_seconds integer
)
returns table (project_id uuid, session_expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_time_value timestamptz := pg_catalog.now();
  rate_allowed boolean;
  matched_code public.project_space_codes%rowtype;
  new_session_id uuid;
begin
  if target_code_hash !~ '^[0-9a-f]{64}$'
    or target_rate_key_hash !~ '^[0-9a-f]{64}$'
    or target_session_hash !~ '^[0-9a-f]{64}$'
    or target_session_seconds not between 300 and 2592000 then
    raise exception 'Invalid project space access parameters';
  end if;

  insert into public.project_space_rate_limits as rate_limit (
    key_hash, attempts, window_started_at, window_ends_at
  ) values (
    target_rate_key_hash,
    1,
    current_time_value,
    current_time_value + interval '15 minutes'
  )
  on conflict (key_hash) do update
    set attempts = case
          when rate_limit.window_ends_at <= current_time_value then 1
          else rate_limit.attempts + 1
        end,
        window_started_at = case
          when rate_limit.window_ends_at <= current_time_value then current_time_value
          else rate_limit.window_started_at
        end,
        window_ends_at = case
          when rate_limit.window_ends_at <= current_time_value
            then current_time_value + interval '15 minutes'
          else rate_limit.window_ends_at
        end
    where rate_limit.window_ends_at <= current_time_value
       or rate_limit.attempts < 5
  returning true into rate_allowed;

  if not coalesce(rate_allowed, false) then
    return;
  end if;

  delete from public.project_space_rate_limits
   where window_ends_at <= current_time_value
     and key_hash <> target_rate_key_hash;

  select code.*
    into matched_code
    from public.project_space_codes as code
    join public.project_space_details as details
      on details.project_id = code.project_id
   where code.code_hash = target_code_hash
     and code.revoked_at is null
     and code.expires_at > current_time_value
     and details.enabled
   for update of code;

  if not found then
    return;
  end if;

  update public.project_space_rate_limits
     set attempts = 1,
         window_started_at = current_time_value,
         window_ends_at = current_time_value + interval '15 minutes'
   where key_hash = target_rate_key_hash;

  update public.project_space_codes
     set last_used_at = current_time_value
   where id = matched_code.id;

  new_session_id := gen_random_uuid();
  project_id := matched_code.project_id;
  session_expires_at := least(
    current_time_value + make_interval(secs => target_session_seconds),
    matched_code.expires_at
  );

  insert into public.project_space_sessions (
    id, project_id, code_id, token_hash, expires_at
  ) values (
    new_session_id,
    matched_code.project_id,
    matched_code.id,
    target_session_hash,
    session_expires_at
  );

  insert into public.project_space_audit_events (
    project_id, actor_session_id, action, entity_type
  ) values (
    matched_code.project_id,
    new_session_id,
    'access_code_exchanged',
    'project_space'
  );

  return next;
end;
$$;

create function public.project_space_session_project(target_session_hash text)
returns table (project_id uuid, session_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select session.project_id, session.id
    from public.project_space_sessions as session
    join public.project_space_codes as code
      on code.id = session.code_id
     and code.project_id = session.project_id
    join public.project_space_details as details
      on details.project_id = session.project_id
   where session.token_hash = target_session_hash
     and session.revoked_at is null
     and session.expires_at > pg_catalog.now()
     and code.revoked_at is null
     and code.expires_at > pg_catalog.now()
     and details.enabled
   limit 1;
$$;

create function public.project_space_revoke_session(target_session_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  session_row public.project_space_sessions%rowtype;
begin
  if target_session_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid project space session';
  end if;

  update public.project_space_sessions
     set revoked_at = pg_catalog.now()
   where token_hash = target_session_hash
     and revoked_at is null
   returning * into session_row;
  if not found then return false; end if;

  insert into public.project_space_audit_events (
    project_id, actor_session_id, action, entity_type, entity_id
  ) values (
    session_row.project_id,
    session_row.id,
    'project_space_session_ended',
    'project_space_session',
    session_row.id
  );
  return true;
end;
$$;

create function public.project_space_approve_stage(
  target_session_hash text,
  target_stage_id uuid,
  target_approver_name text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  session_row public.project_space_sessions%rowtype;
  stage_row public.project_space_stages%rowtype;
  normalized_name text := pg_catalog.btrim(target_approver_name);
begin
  if target_session_hash !~ '^[0-9a-f]{64}$'
    or normalized_name = ''
    or pg_catalog.length(normalized_name) > 120 then
    raise exception 'Invalid project stage approval parameters';
  end if;

  select session.*
    into session_row
    from public.project_space_sessions as session
    join public.project_space_codes as code
      on code.id = session.code_id
     and code.project_id = session.project_id
    join public.project_space_details as details
      on details.project_id = session.project_id
   where session.token_hash = target_session_hash
     and session.revoked_at is null
     and session.expires_at > pg_catalog.now()
     and code.revoked_at is null
     and code.expires_at > pg_catalog.now()
     and details.enabled
   for update of session;

  if not found then
    return false;
  end if;

  select stage.*
    into stage_row
    from public.project_space_stages as stage
   where stage.id = target_stage_id
     and stage.project_id = session_row.project_id
     and stage.status = 'awaiting_approval'
   for update;

  if not found then
    return false;
  end if;

  update public.project_space_stages
     set status = 'approved',
         approved_at = pg_catalog.now(),
         approved_by_session_id = session_row.id,
         approved_by_name = normalized_name,
         updated_at = pg_catalog.now(),
         updated_by = null
   where id = stage_row.id;

  insert into public.project_space_audit_events (
    project_id, actor_session_id, action, entity_type, entity_id,
    old_data, new_data
  ) values (
    session_row.project_id,
    session_row.id,
    'stage_approved',
    'project_space_stage',
    stage_row.id,
    pg_catalog.jsonb_build_object('status', stage_row.status),
    pg_catalog.jsonb_build_object(
      'status', 'approved',
      'approver_name', normalized_name
    )
  );

  return true;
end;
$$;

create function public.project_space_create_thread(
  target_session_hash text,
  target_thread_type text,
  target_title text,
  target_body text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  session_row public.project_space_sessions%rowtype;
  new_thread_id uuid := gen_random_uuid();
  normalized_title text := pg_catalog.btrim(target_title);
  normalized_body text := pg_catalog.btrim(target_body);
begin
  if target_session_hash !~ '^[0-9a-f]{64}$'
    or target_thread_type not in ('comment', 'change_request')
    or pg_catalog.length(normalized_title) not between 1 and 200
    or pg_catalog.length(normalized_body) not between 1 and 8000 then
    raise exception 'Invalid project space thread parameters';
  end if;

  select session.*
    into session_row
    from public.project_space_sessions as session
    join public.project_space_codes as code
      on code.id = session.code_id
     and code.project_id = session.project_id
    join public.project_space_details as details
      on details.project_id = session.project_id
   where session.token_hash = target_session_hash
     and session.revoked_at is null
     and session.expires_at > pg_catalog.now()
     and code.revoked_at is null
     and code.expires_at > pg_catalog.now()
     and details.enabled
   for update of session;

  if not found then
    raise exception 'Project space session is no longer valid';
  end if;

  insert into public.project_space_threads (
    id, project_id, thread_type, title, created_by_session_id
  ) values (
    new_thread_id,
    session_row.project_id,
    target_thread_type,
    normalized_title,
    session_row.id
  );

  insert into public.project_space_messages (
    thread_id, body, created_by_session_id
  ) values (
    new_thread_id,
    normalized_body,
    session_row.id
  );

  insert into public.project_space_audit_events (
    project_id, actor_session_id, action, entity_type, entity_id,
    new_data
  ) values (
    session_row.project_id,
    session_row.id,
    'client_thread_created',
    'project_space_thread',
    new_thread_id,
    pg_catalog.jsonb_build_object('thread_type', target_thread_type)
  );

  return new_thread_id;
end;
$$;

create function public.project_space_reply_to_thread(
  target_session_hash text,
  target_thread_id uuid,
  target_body text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  session_row public.project_space_sessions%rowtype;
  thread_row public.project_space_threads%rowtype;
  message_id uuid := gen_random_uuid();
  normalized_body text := pg_catalog.btrim(target_body);
begin
  if target_session_hash !~ '^[0-9a-f]{64}$'
    or pg_catalog.length(normalized_body) not between 1 and 8000 then
    raise exception 'Invalid project space reply parameters';
  end if;

  select session.*
    into session_row
    from public.project_space_sessions as session
    join public.project_space_codes as code
      on code.id = session.code_id
     and code.project_id = session.project_id
    join public.project_space_details as details
      on details.project_id = session.project_id
   where session.token_hash = target_session_hash
     and session.revoked_at is null
     and session.expires_at > pg_catalog.now()
     and code.revoked_at is null
     and code.expires_at > pg_catalog.now()
     and details.enabled
   for update of session;

  if not found then
    raise exception 'Project space session is no longer valid';
  end if;

  select thread.*
    into thread_row
    from public.project_space_threads as thread
   where thread.id = target_thread_id
     and thread.project_id = session_row.project_id
     and thread.status <> 'closed'
   for update;

  if not found then
    raise exception 'Project space thread is unavailable';
  end if;

  insert into public.project_space_messages (
    id, thread_id, body, created_by_session_id
  ) values (
    message_id,
    thread_row.id,
    normalized_body,
    session_row.id
  );

  update public.project_space_threads
     set updated_at = pg_catalog.now()
   where id = thread_row.id;

  insert into public.project_space_audit_events (
    project_id, actor_session_id, action, entity_type, entity_id
  ) values (
    session_row.project_id,
    session_row.id,
    'client_thread_replied',
    'project_space_thread',
    thread_row.id
  );

  return message_id;
end;
$$;

create function public.prevent_project_space_audit_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Project space audit events are append-only';
end;
$$;

create trigger project_space_audit_events_append_only
before update or delete on public.project_space_audit_events
for each row
execute function public.prevent_project_space_audit_mutation();

alter table public.project_space_details enable row level security;
alter table public.project_space_sessions enable row level security;
alter table public.project_space_codes enable row level security;
alter table public.project_space_rate_limits enable row level security;
alter table public.project_space_stages enable row level security;
alter table public.project_space_threads enable row level security;
alter table public.project_space_messages enable row level security;
alter table public.project_space_files enable row level security;
alter table public.project_space_audit_events enable row level security;

revoke all on table public.project_space_details,
  public.project_space_sessions,
  public.project_space_codes,
  public.project_space_rate_limits,
  public.project_space_stages,
  public.project_space_threads,
  public.project_space_messages,
  public.project_space_files,
  public.project_space_audit_events
  from public, anon, authenticated, service_role;

grant all on table public.project_space_details,
  public.project_space_sessions,
  public.project_space_codes,
  public.project_space_rate_limits,
  public.project_space_stages,
  public.project_space_threads,
  public.project_space_messages,
  public.project_space_files,
  public.project_space_audit_events
  to service_role;

revoke all on function public.project_space_exchange_code(text, text, text, integer)
  from public, anon, authenticated, service_role;
revoke all on function public.project_space_session_project(text)
  from public, anon, authenticated, service_role;
revoke all on function public.project_space_revoke_session(text)
  from public, anon, authenticated, service_role;
revoke all on function public.project_space_approve_stage(text, uuid, text)
  from public, anon, authenticated, service_role;
revoke all on function public.project_space_create_thread(text, text, text, text)
  from public, anon, authenticated, service_role;
revoke all on function public.project_space_reply_to_thread(text, uuid, text)
  from public, anon, authenticated, service_role;
revoke all on function public.project_space_require_project_manager(uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.project_space_seed_stages(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.project_space_admin_save_details(uuid, uuid, boolean, text, text, text)
  from public, anon, authenticated, service_role;
revoke all on function public.project_space_admin_issue_code(uuid, uuid, text, timestamptz)
  from public, anon, authenticated, service_role;
revoke all on function public.project_space_admin_revoke_code(uuid, uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.project_space_admin_update_stage(uuid, uuid, text, text)
  from public, anon, authenticated, service_role;
revoke all on function public.project_space_admin_update_thread(uuid, uuid, uuid, text, text, boolean)
  from public, anon, authenticated, service_role;
revoke all on function public.prevent_project_space_audit_mutation()
  from public, anon, authenticated, service_role;

grant execute on function public.project_space_exchange_code(text, text, text, integer)
  to service_role;
grant execute on function public.project_space_session_project(text)
  to service_role;
grant execute on function public.project_space_revoke_session(text)
  to service_role;
grant execute on function public.project_space_approve_stage(text, uuid, text)
  to service_role;
grant execute on function public.project_space_create_thread(text, text, text, text)
  to service_role;
grant execute on function public.project_space_reply_to_thread(text, uuid, text)
  to service_role;
grant execute on function public.project_space_admin_save_details(uuid, uuid, boolean, text, text, text)
  to service_role;
grant execute on function public.project_space_admin_issue_code(uuid, uuid, text, timestamptz)
  to service_role;
grant execute on function public.project_space_admin_revoke_code(uuid, uuid, uuid)
  to service_role;
grant execute on function public.project_space_admin_update_stage(uuid, uuid, text, text)
  to service_role;
grant execute on function public.project_space_admin_update_thread(uuid, uuid, uuid, text, text, boolean)
  to service_role;

insert into storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
) values (
  'quozira-project-space-files',
  'Quozira Project Space Files',
  false,
  5242880,
  array['application/pdf', 'image/jpeg', 'image/png']::text[]
);

create policy project_space_files_no_browser_storage_access
  on storage.objects
  as restrictive
  for all
  to anon, authenticated
  using (bucket_id <> 'quozira-project-space-files')
  with check (bucket_id <> 'quozira-project-space-files');

commit;
