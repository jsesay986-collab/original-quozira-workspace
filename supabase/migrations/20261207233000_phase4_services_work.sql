begin;

do $preflight$
begin
  if to_regclass('public.clients') is null
    or to_regclass('public.profiles') is null
    or to_regclass('public.staff_assignments') is null
    or to_regclass('public.client_staff_details') is null
    or to_regprocedure('public.is_admin()') is null
    or to_regprocedure('public.is_assigned_to_client(uuid)') is null
    or to_regprocedure('public.user_client_ids()') is null then
    raise exception
      'Preflight failed: apply and verify the foundation and client-security migrations first.';
  end if;

  if to_regclass('public.services') is not null
    or to_regclass('public.client_subscriptions') is not null
    or to_regclass('public.projects') is not null
    or to_regclass('public.project_members') is not null
    or to_regclass('public.tasks') is not null
    or to_regclass('public.time_entries') is not null
    or to_regclass('public.work_requests') is not null then
    raise exception
      'Preflight failed: Phase 4 tables already exist; inspect the migration state and use the catalogue-scope follow-up if needed.';
  end if;
end;
$preflight$;

create table public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
    check (length(trim(name)) between 1 and 160),
  category text not null
    check (category in (
      'customer_care',
      'customer_experience',
      'business_operations',
      'quality_assurance',
      'digital_ai',
      'bookkeeping'
    )),
  description text not null default ''
    check (length(description) <= 4000),
  hourly_rate_usd numeric(12, 2) not null default 0
    check (hourly_rate_usd >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.client_subscriptions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null
    references public.clients (id) on delete restrict,
  service_id uuid not null
    references public.services (id) on delete restrict,
  hours_per_month numeric(8, 2) not null
    check (hours_per_month > 0),
  hourly_rate_usd numeric(12, 2) not null
    check (hourly_rate_usd >= 0),
  start_date date not null,
  end_date date,
  status text not null default 'active'
    check (status in ('active', 'paused', 'ended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, client_id),
  check (end_date is null or end_date >= start_date)
);

create index client_subscriptions_client_status_idx
  on public.client_subscriptions (client_id, status, start_date);
create index client_subscriptions_service_id_idx
  on public.client_subscriptions (service_id);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null
    references public.clients (id) on delete restrict,
  name text not null
    check (length(trim(name)) between 1 and 200),
  description text not null default ''
    check (length(description) <= 8000),
  status text not null default 'planned'
    check (status in ('planned', 'active', 'on_hold', 'completed', 'cancelled')),
  manager_id uuid
    references public.profiles (id) on delete restrict,
  start_date date,
  due_date date,
  progress_percent smallint not null default 0
    check (progress_percent between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, client_id),
  check (due_date is null or start_date is null or due_date >= start_date)
);

create index projects_client_status_idx
  on public.projects (client_id, status);
create index projects_manager_id_idx
  on public.projects (manager_id)
  where manager_id is not null;

create table public.project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null
    references public.projects (id) on delete restrict,
  user_id uuid not null
    references public.profiles (id) on delete restrict,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, user_id)
);

create index project_members_user_active_idx
  on public.project_members (user_id, project_id)
  where ended_at is null;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null
    references public.projects (id) on delete restrict,
  title text not null
    check (length(trim(title)) between 1 and 200),
  description text not null default ''
    check (length(description) <= 8000),
  status text not null default 'todo'
    check (status in ('todo', 'in_progress', 'in_review', 'done')),
  priority text not null default 'normal'
    check (priority in ('low', 'normal', 'high', 'urgent')),
  assignee_id uuid
    references public.profiles (id) on delete restrict,
  due_date date,
  client_visible boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, project_id)
);

create index tasks_project_status_idx
  on public.tasks (project_id, status);
create index tasks_assignee_status_idx
  on public.tasks (assignee_id, status)
  where assignee_id is not null;
create index tasks_client_visible_idx
  on public.tasks (project_id, due_date)
  where client_visible;

create table public.time_entries (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null
    references public.profiles (id) on delete restrict,
  client_id uuid not null
    references public.clients (id) on delete restrict,
  subscription_id uuid not null,
  project_id uuid,
  task_id uuid,
  work_date date not null,
  hours numeric(5, 2) not null
    check (hours > 0 and hours <= 24),
  description text not null default ''
    check (length(description) <= 2000),
  billable boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (subscription_id, client_id)
    references public.client_subscriptions (id, client_id) on delete restrict,
  foreign key (project_id, client_id)
    references public.projects (id, client_id) on delete restrict,
  foreign key (task_id, project_id)
    references public.tasks (id, project_id) on delete restrict,
  check (task_id is null or project_id is not null)
);

create index time_entries_client_date_idx
  on public.time_entries (client_id, work_date);
create index time_entries_subscription_date_idx
  on public.time_entries (subscription_id, work_date);
create index time_entries_employee_date_idx
  on public.time_entries (employee_id, work_date);
create index time_entries_project_date_idx
  on public.time_entries (project_id, work_date)
  where project_id is not null;

create table public.work_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null
    references public.clients (id) on delete restrict,
  submitted_by uuid not null
    references public.profiles (id) on delete restrict,
  title text not null
    check (length(trim(title)) between 1 and 200),
  description text not null
    check (length(trim(description)) between 1 and 8000),
  service_id uuid
    references public.services (id) on delete restrict,
  priority text not null default 'normal'
    check (priority in ('low', 'normal', 'high', 'urgent')),
  status text not null default 'new'
    check (status in ('new', 'reviewing', 'accepted', 'declined', 'converted')),
  converted_project_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (converted_project_id, client_id)
    references public.projects (id, client_id) on delete restrict,
  check (status <> 'converted' or converted_project_id is not null)
);

create index work_requests_client_status_idx
  on public.work_requests (client_id, status, created_at desc);
create index work_requests_service_id_idx
  on public.work_requests (service_id)
  where service_id is not null;

create trigger services_set_updated_at
before update on public.services
for each row
execute function public.set_updated_at();

create trigger client_subscriptions_set_updated_at
before update on public.client_subscriptions
for each row
execute function public.set_updated_at();

create trigger projects_set_updated_at
before update on public.projects
for each row
execute function public.set_updated_at();

create trigger project_members_set_updated_at
before update on public.project_members
for each row
execute function public.set_updated_at();

create trigger tasks_set_updated_at
before update on public.tasks
for each row
execute function public.set_updated_at();

create trigger time_entries_set_updated_at
before update on public.time_entries
for each row
execute function public.set_updated_at();

create trigger work_requests_set_updated_at
before update on public.work_requests
for each row
execute function public.set_updated_at();

create function public.is_assigned_manager_to_client(target_client_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    public.current_user_role() = 'manager'::public.app_role
    and exists (
      select 1
      from public.staff_assignments as assignment
      join public.profiles as profile
        on profile.id = assignment.employee_id
      where assignment.client_id = target_client_id
        and assignment.employee_id = (select auth.uid())
        and assignment.assignment_role = 'manager'
        and assignment.revoked_at is null
        and profile.status = 'active'::public.profile_status
    )
    or (
      public.current_user_role() = 'manager'::public.app_role
      and exists (
        select 1
        from public.client_staff_details as staff_details
        where staff_details.client_id = target_client_id
          and staff_details.account_manager_id = (select auth.uid())
      )
    ),
    false
  );
$$;

create function public.is_project_member(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.project_members as member
    join public.profiles as profile
      on profile.id = member.user_id
    where member.project_id = target_project_id
      and member.user_id = (select auth.uid())
      and member.ended_at is null
      and profile.status = 'active'::public.profile_status
      and profile.role in (
        'manager'::public.app_role,
        'employee'::public.app_role
      )
  );
$$;

create function public.is_assigned_to_project_client(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.projects as project
    where project.id = target_project_id
      and public.is_assigned_to_client(project.client_id)
  );
$$;

create function public.is_project_client(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.projects as project
    where project.id = target_project_id
      and project.client_id in (select public.user_client_ids())
  );
$$;

create function public.can_manage_project(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    public.is_admin()
    or exists (
      select 1
      from public.projects as project
      where project.id = target_project_id
        and public.is_assigned_manager_to_client(project.client_id)
    ),
    false
  );
$$;

create function public.is_subscribed_to_service(target_service_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.client_subscriptions as subscription
    where subscription.service_id = target_service_id
      and subscription.status = 'active'
      and subscription.client_id in (select public.user_client_ids())
  );
$$;

create function public.is_assigned_to_service(target_service_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.client_subscriptions as subscription
    where subscription.service_id = target_service_id
      and public.is_assigned_to_client(subscription.client_id)
  );
$$;

create function public.profile_is_assigned_to_client(
  target_profile_id uuid,
  target_client_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles as profile
    join public.staff_assignments as assignment
      on assignment.employee_id = profile.id
    where profile.id = target_profile_id
      and profile.status = 'active'::public.profile_status
      and profile.role::text = assignment.assignment_role
      and assignment.client_id = target_client_id
      and assignment.revoked_at is null
  )
  or exists (
    select 1
    from public.profiles as profile
    join public.client_staff_details as staff_details
      on staff_details.account_manager_id = profile.id
    where profile.id = target_profile_id
      and profile.role = 'manager'::public.app_role
      and profile.status = 'active'::public.profile_status
      and staff_details.client_id = target_client_id
  );
$$;

create or replace function public.is_project_member(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.project_members as member
    join public.projects as project
      on project.id = member.project_id
    join public.profiles as profile
      on profile.id = member.user_id
    where member.project_id = target_project_id
      and member.user_id = (select auth.uid())
      and member.ended_at is null
      and profile.status = 'active'::public.profile_status
      and profile.role in (
        'manager'::public.app_role,
        'employee'::public.app_role
      )
      and public.profile_is_assigned_to_client(profile.id, project.client_id)
  );
$$;

create function public.ensure_project_manager_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.manager_id is null then
    return new;
  end if;

  if not exists (
    select 1
    from public.profiles as profile
    join public.staff_assignments as assignment
      on assignment.employee_id = profile.id
    where profile.id = new.manager_id
      and profile.role = 'manager'::public.app_role
      and profile.status = 'active'::public.profile_status
      and assignment.client_id = new.client_id
      and assignment.assignment_role = 'manager'
      and assignment.revoked_at is null
  ) and not exists (
    select 1
    from public.profiles as profile
    join public.client_staff_details as staff_details
      on staff_details.account_manager_id = profile.id
    where profile.id = new.manager_id
      and profile.role = 'manager'::public.app_role
      and profile.status = 'active'::public.profile_status
      and staff_details.client_id = new.client_id
  ) then
    raise exception 'Project managers must be active managers assigned to the client';
  end if;

  return new;
end;
$$;

create trigger projects_manager_assignment_guard
before insert or update of manager_id, client_id on public.projects
for each row
execute function public.ensure_project_manager_assignment();

create function public.ensure_subscription_service()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin()
    and (
      (tg_op = 'INSERT' and new.hourly_rate_usd <> 0)
      or (
        tg_op = 'UPDATE'
        and new.hourly_rate_usd is distinct from old.hourly_rate_usd
      )
    ) then
    raise exception 'Only an AAL2 administrator may set subscription rate snapshots';
  end if;

  if tg_op = 'UPDATE' and new.client_id is distinct from old.client_id then
    raise exception 'A subscription cannot be moved to another client';
  end if;

  if tg_op = 'INSERT' or new.service_id is distinct from old.service_id then
    if not exists (
      select 1
      from public.services as service
      where service.id = new.service_id
        and service.active
    ) then
      raise exception 'New subscriptions require an active service';
    end if;
  end if;

  return new;
end;
$$;

create trigger client_subscriptions_service_guard
before insert or update of client_id, service_id, hourly_rate_usd
on public.client_subscriptions
for each row
execute function public.ensure_subscription_service();

create function public.ensure_project_client_immutable()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.client_id is distinct from old.client_id then
    raise exception 'A project cannot be moved to another client';
  end if;

  return new;
end;
$$;

create trigger projects_client_immutable
before update of client_id on public.projects
for each row
execute function public.ensure_project_client_immutable();

create function public.ensure_project_member_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.ended_at is not null then
    return new;
  end if;

  if not exists (
    select 1
    from public.projects as project
    join public.profiles as profile
      on profile.id = new.user_id
    where project.id = new.project_id
      and profile.status = 'active'::public.profile_status
      and profile.role in (
        'manager'::public.app_role,
        'employee'::public.app_role
      )
      and public.profile_is_assigned_to_client(profile.id, project.client_id)
  ) then
    raise exception 'Project members must be active staff assigned to the project client';
  end if;

  return new;
end;
$$;

create trigger project_members_assignment_guard
before insert or update of project_id, user_id, ended_at on public.project_members
for each row
execute function public.ensure_project_member_assignment();

create function public.ensure_task_assignee_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assignee_id is null then
    return new;
  end if;

  if not exists (
    select 1
    from public.projects as project
    join public.profiles as profile
      on profile.id = new.assignee_id
    where project.id = new.project_id
      and profile.status = 'active'::public.profile_status
      and profile.role in (
        'manager'::public.app_role,
        'employee'::public.app_role
      )
      and public.profile_is_assigned_to_client(profile.id, project.client_id)
  ) then
    raise exception 'Task assignees must be active staff assigned to the project client';
  end if;

  return new;
end;
$$;

create trigger tasks_assignee_assignment_guard
before insert or update of project_id, assignee_id on public.tasks
for each row
execute function public.ensure_task_assignee_assignment();

create function public.ensure_time_entry_links()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  subscription_start date;
  subscription_end date;
  subscription_status text;
  employee_role public.app_role;
  employee_status public.profile_status;
begin
  select subscription.start_date, subscription.end_date, subscription.status
  into subscription_start, subscription_end, subscription_status
  from public.client_subscriptions as subscription
  where subscription.id = new.subscription_id
    and subscription.client_id = new.client_id;

  if not found
    or subscription_status <> 'active'
    or new.work_date < subscription_start
    or (subscription_end is not null and new.work_date > subscription_end) then
    raise exception 'Time entries must use an active subscription for the same client and work date';
  end if;

  select profile.role, profile.status
  into employee_role, employee_status
  from public.profiles as profile
  where profile.id = new.employee_id;

  if not found
    or employee_role not in (
      'manager'::public.app_role,
      'employee'::public.app_role
    )
    or employee_status <> 'active'::public.profile_status then
    raise exception 'Time entries require an active manager or employee profile';
  end if;

  if not public.profile_is_assigned_to_client(new.employee_id, new.client_id) then
    raise exception 'Time-entry employees must be assigned to the same client';
  end if;

  if new.project_id is not null
    and not exists (
      select 1
      from public.projects as project
      where project.id = new.project_id
        and project.client_id = new.client_id
    ) then
    raise exception 'Time entry project must belong to the same client';
  end if;

  if new.task_id is not null
    and not exists (
      select 1
      from public.tasks as task
      where task.id = new.task_id
        and task.project_id = new.project_id
    ) then
    raise exception 'Time entry task must belong to the selected project';
  end if;

  return new;
end;
$$;

create trigger time_entries_link_guard
before insert or update of employee_id, client_id, subscription_id, project_id, task_id, work_date
on public.time_entries
for each row
execute function public.ensure_time_entry_links();

create function public.ensure_work_request_conversion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
    and (
      new.client_id is distinct from old.client_id
      or new.submitted_by is distinct from old.submitted_by
    ) then
    raise exception 'A work request cannot be moved to another client or submitter';
  end if;

  if tg_op = 'UPDATE' and old.status = 'converted'
    and new.status is distinct from old.status then
    raise exception 'A converted work request cannot change status';
  end if;

  if tg_op = 'UPDATE'
    and new.status = 'converted'
    and old.status <> 'accepted' then
    raise exception 'Only an accepted work request can be converted';
  end if;

  if tg_op = 'UPDATE'
    and new.converted_project_id is distinct from old.converted_project_id
    and (
      old.status <> 'accepted'
      or new.status <> 'converted'
      or old.converted_project_id is not null
      or new.converted_project_id is null
    ) then
    raise exception 'A work request project link can only be set during conversion';
  end if;

  if new.converted_project_id is not null
    and not exists (
      select 1
      from public.projects as project
      where project.id = new.converted_project_id
        and project.client_id = new.client_id
    ) then
    raise exception 'Converted project must belong to the same client as the work request';
  end if;

  if tg_op = 'INSERT'
    and not exists (
      select 1
      from public.profiles as profile
      where profile.id = new.submitted_by
        and profile.role = 'client'::public.app_role
        and profile.status = 'active'::public.profile_status
    ) then
    raise exception 'Work requests must be submitted by an active client profile';
  end if;

  if (tg_op = 'INSERT' or new.service_id is distinct from old.service_id)
    and new.service_id is not null
    and not exists (
      select 1
      from public.services as service
      where service.id = new.service_id
        and service.active
    ) then
    raise exception 'Work requests can reference only an active service';
  end if;

  return new;
end;
$$;

create trigger work_requests_guard
before insert or update of
  client_id, submitted_by, service_id, converted_project_id, status
on public.work_requests
for each row
execute function public.ensure_work_request_conversion();

create function public.client_monthly_service_usage(target_month date)
returns table (
  service_id uuid,
  service_name text,
  hours_per_month numeric,
  hours_used numeric,
  hours_remaining numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  with month_window as (
    select
      date_trunc('month', target_month::timestamp)::date as month_start,
      (date_trunc('month', target_month::timestamp) + interval '1 month')::date as next_month
  ),
  usage as (
    select
      entry.subscription_id,
      sum(entry.hours) as hours_used
    from public.time_entries as entry
    cross join month_window
    where entry.client_id in (select public.user_client_ids())
      and entry.work_date >= month_window.month_start
      and entry.work_date < month_window.next_month
    group by entry.subscription_id
  )
  select
    service.id,
    service.name,
    subscription.hours_per_month,
    coalesce(usage.hours_used, 0)::numeric,
    subscription.hours_per_month - coalesce(usage.hours_used, 0)
  from public.client_subscriptions as subscription
  join public.services as service
    on service.id = subscription.service_id
  cross join month_window
  left join usage
    on usage.subscription_id = subscription.id
  where public.current_user_role() = 'client'::public.app_role
    and subscription.client_id in (select public.user_client_ids())
    and subscription.status = 'active'
    and subscription.start_date < month_window.next_month
    and (subscription.end_date is null or subscription.end_date >= month_window.month_start)
  order by service.name;
$$;

create function public.admin_service_rate_cards()
returns table (
  id uuid,
  name text,
  hourly_rate_usd numeric,
  active boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select service.id, service.name, service.hourly_rate_usd, service.active
  from public.services as service
  where public.is_admin();
$$;

create function public.admin_subscription_rate_cards()
returns table (
  id uuid,
  client_id uuid,
  service_id uuid,
  hours_per_month numeric,
  hourly_rate_usd numeric,
  monthly_cost_usd numeric,
  start_date date,
  end_date date,
  status text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    subscription.id,
    subscription.client_id,
    subscription.service_id,
    subscription.hours_per_month,
    subscription.hourly_rate_usd,
    subscription.hours_per_month * subscription.hourly_rate_usd,
    subscription.start_date,
    subscription.end_date,
    subscription.status
  from public.client_subscriptions as subscription
  where public.is_admin();
$$;

create function public.list_project_staff(target_client_id uuid)
returns table (
  id uuid,
  full_name text,
  role public.app_role,
  job_title text
)
language sql
stable
security definer
set search_path = ''
as $$
  select profile.id, profile.full_name, profile.role, profile.job_title
  from public.profiles as profile
  where (
      public.is_admin()
      or public.is_assigned_manager_to_client(target_client_id)
    )
    and profile.status = 'active'::public.profile_status
    and profile.role in (
      'manager'::public.app_role,
      'employee'::public.app_role
    )
    and public.profile_is_assigned_to_client(profile.id, target_client_id)
  order by profile.role, profile.full_name, profile.id;
$$;

create function public.convert_work_request_to_project(target_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_row public.work_requests%rowtype;
  new_project_id uuid;
begin
  select request.*
  into request_row
  from public.work_requests as request
  where request.id = target_request_id
  for update;

  if not found then
    raise exception 'Work request is unavailable';
  end if;

  if not (
    public.is_admin()
    or public.is_assigned_manager_to_client(request_row.client_id)
  ) then
    raise exception 'Only an administrator or assigned manager can convert requests';
  end if;

  if request_row.status = 'converted'
    and request_row.converted_project_id is not null then
    return request_row.converted_project_id;
  end if;

  if request_row.status <> 'accepted' then
    raise exception 'Only accepted work requests can be converted';
  end if;

  insert into public.projects (
    client_id,
    name,
    description,
    status,
    progress_percent
  )
  values (
    request_row.client_id,
    request_row.title,
    request_row.description,
    'planned',
    0
  )
  returning id into new_project_id;

  update public.work_requests
  set status = 'converted',
      converted_project_id = new_project_id
  where id = request_row.id;

  if not found then
    raise exception 'Work request conversion could not be completed';
  end if;

  return new_project_id;
end;
$$;

revoke all on function public.is_assigned_manager_to_client(uuid)
  from public, anon, service_role;
revoke all on function public.is_project_member(uuid)
  from public, anon, service_role;
revoke all on function public.is_assigned_to_project_client(uuid)
  from public, anon, service_role;
revoke all on function public.is_project_client(uuid)
  from public, anon, service_role;
revoke all on function public.can_manage_project(uuid)
  from public, anon, service_role;
revoke all on function public.is_subscribed_to_service(uuid)
  from public, anon, service_role;
revoke all on function public.is_assigned_to_service(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.profile_is_assigned_to_client(uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.ensure_project_manager_assignment()
  from public, anon, authenticated, service_role;
revoke all on function public.ensure_subscription_service()
  from public, anon, authenticated, service_role;
revoke all on function public.ensure_project_client_immutable()
  from public, anon, authenticated, service_role;
revoke all on function public.ensure_project_member_assignment()
  from public, anon, authenticated, service_role;
revoke all on function public.ensure_task_assignee_assignment()
  from public, anon, authenticated, service_role;
revoke all on function public.ensure_time_entry_links()
  from public, anon, authenticated, service_role;
revoke all on function public.ensure_work_request_conversion()
  from public, anon, authenticated, service_role;
revoke all on function public.client_monthly_service_usage(date)
  from public, anon, service_role;
revoke all on function public.admin_service_rate_cards()
  from public, anon, service_role;
revoke all on function public.admin_subscription_rate_cards()
  from public, anon, service_role;
revoke all on function public.list_project_staff(uuid)
  from public, anon, service_role;
revoke all on function public.convert_work_request_to_project(uuid)
  from public, anon, service_role;

grant execute on function public.is_assigned_manager_to_client(uuid)
  to authenticated;
grant execute on function public.is_project_member(uuid)
  to authenticated;
grant execute on function public.is_assigned_to_project_client(uuid)
  to authenticated;
grant execute on function public.is_project_client(uuid)
  to authenticated;
grant execute on function public.can_manage_project(uuid)
  to authenticated;
grant execute on function public.is_subscribed_to_service(uuid)
  to authenticated;
grant execute on function public.is_assigned_to_service(uuid)
  to authenticated;
grant execute on function public.client_monthly_service_usage(date)
  to authenticated;
grant execute on function public.admin_service_rate_cards()
  to authenticated;
grant execute on function public.admin_subscription_rate_cards()
  to authenticated;
grant execute on function public.list_project_staff(uuid)
  to authenticated;
grant execute on function public.convert_work_request_to_project(uuid)
  to authenticated;

alter table public.services enable row level security;
alter table public.client_subscriptions enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.tasks enable row level security;
alter table public.time_entries enable row level security;
alter table public.work_requests enable row level security;

revoke all on table public.services
  from public, anon, authenticated, service_role;
revoke all on table public.client_subscriptions
  from public, anon, authenticated, service_role;
revoke all on table public.projects
  from public, anon, authenticated, service_role;
revoke all on table public.project_members
  from public, anon, authenticated, service_role;
revoke all on table public.tasks
  from public, anon, authenticated, service_role;
revoke all on table public.time_entries
  from public, anon, authenticated, service_role;
revoke all on table public.work_requests
  from public, anon, authenticated, service_role;

grant select (id, name, category, description, active, created_at, updated_at)
  on table public.services to authenticated;
grant insert (name, category, description, hourly_rate_usd, active)
  on table public.services to authenticated;
grant update (name, category, description, hourly_rate_usd, active)
  on table public.services to authenticated;

grant select (
  id, client_id, service_id, hours_per_month, start_date, end_date, status,
  created_at, updated_at
) on table public.client_subscriptions to authenticated;
grant insert (
  client_id, service_id, hours_per_month, hourly_rate_usd, start_date, end_date, status
) on table public.client_subscriptions to authenticated;
grant update (
  client_id, service_id, hours_per_month, hourly_rate_usd, start_date, end_date, status
) on table public.client_subscriptions to authenticated;

grant select, insert, update on table public.projects to authenticated;
grant select, insert, update on table public.project_members to authenticated;
grant select, insert, update on table public.tasks to authenticated;
grant select, insert, update on table public.time_entries to authenticated;
grant select, insert on table public.work_requests to authenticated;
grant update (status) on table public.work_requests to authenticated;

create policy services_select_authorized
  on public.services
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (select public.is_assigned_to_service(id))
    or (active and (select public.is_subscribed_to_service(id)))
  );

create policy services_insert_admin
  on public.services
  for insert
  to authenticated
  with check ((select public.is_admin()));

create policy services_update_admin
  on public.services
  for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy client_subscriptions_select_authorized
  on public.client_subscriptions
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
    or (
      (select public.current_user_role()) = 'employee'::public.app_role
      and (select public.is_assigned_to_client(client_id))
    )
    or client_id in (select public.user_client_ids())
  );

create policy client_subscriptions_insert_authorized
  on public.client_subscriptions
  for insert
  to authenticated
  with check (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
  );

create policy client_subscriptions_update_authorized
  on public.client_subscriptions
  for update
  to authenticated
  using (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
  )
  with check (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
  );

create policy projects_select_authorized
  on public.projects
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (select public.is_assigned_to_client(client_id))
    or client_id in (select public.user_client_ids())
  );

create policy projects_insert_authorized
  on public.projects
  for insert
  to authenticated
  with check (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
  );

create policy projects_update_authorized
  on public.projects
  for update
  to authenticated
  using (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
  )
  with check (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
  );

create policy project_members_select_staff
  on public.project_members
  for select
  to authenticated
  using (
    (select public.can_manage_project(project_id))
    or (
      user_id = (select auth.uid())
      and (select public.is_project_member(project_id))
    )
  );

create policy project_members_insert_manager
  on public.project_members
  for insert
  to authenticated
  with check ((select public.can_manage_project(project_id)));

create policy project_members_update_manager
  on public.project_members
  for update
  to authenticated
  using ((select public.can_manage_project(project_id)))
  with check ((select public.can_manage_project(project_id)));

create policy tasks_select_authorized
  on public.tasks
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (select public.can_manage_project(project_id))
    or (
      assignee_id = (select auth.uid())
      and (select public.is_project_member(project_id))
    )
    or (
      client_visible
      and (select public.is_project_client(project_id))
    )
  );

create policy tasks_insert_manager
  on public.tasks
  for insert
  to authenticated
  with check ((select public.can_manage_project(project_id)));

create policy tasks_update_manager
  on public.tasks
  for update
  to authenticated
  using ((select public.can_manage_project(project_id)))
  with check ((select public.can_manage_project(project_id)));

create policy time_entries_select_staff
  on public.time_entries
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (
      (select public.is_assigned_manager_to_client(client_id))
    )
    or (
      employee_id = (select auth.uid())
      and (select public.current_user_role()) = 'employee'::public.app_role
      and (select public.is_assigned_to_client(client_id))
    )
  );

create policy time_entries_insert_authorized
  on public.time_entries
  for insert
  to authenticated
  with check (
    (select public.is_admin())
    or (
      employee_id = (select auth.uid())
      and (select public.current_user_role()) in (
        'manager'::public.app_role,
        'employee'::public.app_role
      )
      and (select public.is_assigned_to_client(client_id))
    )
  );

create policy time_entries_update_manager
  on public.time_entries
  for update
  to authenticated
  using (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
  )
  with check (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
  );

create policy work_requests_select_authorized
  on public.work_requests
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
    or client_id in (select public.user_client_ids())
  );

create policy work_requests_insert_client
  on public.work_requests
  for insert
  to authenticated
  with check (
    (select public.current_user_role()) = 'client'::public.app_role
    and client_id in (select public.user_client_ids())
    and submitted_by = (select auth.uid())
    and status = 'new'
    and converted_project_id is null
  );

create policy work_requests_update_manager
  on public.work_requests
  for update
  to authenticated
  using (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
  )
  with check (
    (select public.is_admin())
    or (select public.is_assigned_manager_to_client(client_id))
  );

commit;
