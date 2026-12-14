begin;

do $preflight$
begin
  if to_regclass('public.projects') is null
    or to_regclass('public.tasks') is null
    or to_regprocedure('public.can_manage_project(uuid)') is null
    or to_regprocedure('public.is_project_client(uuid)') is null
    or to_regprocedure('public.is_project_member(uuid)') is null then
    raise exception 'Preflight failed: apply and verify the Phase 4 project/task migration first.';
  end if;

  if to_regclass('public.project_milestones') is not null
    or to_regclass('public.task_checklist_items') is not null
    or to_regclass('public.task_dependencies') is not null
    or to_regclass('public.task_comments') is not null then
    raise exception 'Preflight failed: project/task completion objects already exist.';
  end if;
end;
$preflight$;

alter table public.projects
  add column if not exists client_visible boolean not null default false,
  add column project_code text,
  add column budget_total numeric(12,2)
    check (budget_total is null or budget_total >= 0),
  add column revenue_expected numeric(12,2)
    check (revenue_expected is null or revenue_expected >= 0),
  add column cost_incurred numeric(12,2)
    not null default 0
    check (cost_incurred >= 0);

create unique index projects_project_code_lower_uidx
  on public.projects (lower(project_code))
  where project_code is not null;

alter table public.tasks
  add column recurrence_rule text
    check (recurrence_rule is null or recurrence_rule in ('daily', 'weekly', 'monthly')),
  add column recurrence_end_date date,
  add constraint tasks_recurrence_end_valid
    check (recurrence_end_date is null or due_date is null or recurrence_end_date >= due_date);

create table public.project_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null
    references public.projects (id) on delete restrict,
  name text not null
    check (length(trim(name)) between 1 and 200),
  description text not null default ''
    check (length(description) <= 8000),
  due_date date,
  status text not null default 'pending'
    check (status in ('pending', 'achieved', 'cancelled')),
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index project_milestones_project_due_idx
  on public.project_milestones (project_id, due_date, id);

create table public.task_checklist_items (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null
    references public.tasks (id) on delete restrict,
  title text not null
    check (length(trim(title)) between 1 and 200),
  completed boolean not null default false,
  sort_order integer not null default 0
    check (sort_order >= 0),
  completed_by uuid
    references public.profiles (id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index task_checklist_task_sort_idx
  on public.task_checklist_items (task_id, sort_order, id);

create table public.task_dependencies (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null
    references public.tasks (id) on delete restrict,
  depends_on_task_id uuid not null
    references public.tasks (id) on delete restrict,
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (task_id, depends_on_task_id),
  check (task_id <> depends_on_task_id)
);

create table public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null
    references public.tasks (id) on delete restrict,
  author_id uuid not null
    references public.profiles (id) on delete restrict,
  body text not null
    check (length(trim(body)) between 1 and 8000),
  client_visible boolean not null default false,
  created_at timestamptz not null default now()
);

create index task_comments_task_created_idx
  on public.task_comments (task_id, created_at, id);

create trigger project_milestones_set_updated_at
before update on public.project_milestones
for each row execute function public.set_updated_at();

alter table public.project_milestones enable row level security;
alter table public.task_checklist_items enable row level security;
alter table public.task_dependencies enable row level security;
alter table public.task_comments enable row level security;

revoke all on table
  public.project_milestones,
  public.task_checklist_items,
  public.task_dependencies,
  public.task_comments
  from public, anon, authenticated, service_role;

grant select on table
  public.project_milestones,
  public.task_checklist_items,
  public.task_dependencies,
  public.task_comments
  to authenticated;
grant insert, update on table public.project_milestones to authenticated;
grant insert, update, delete on table public.task_checklist_items to authenticated;
grant insert, delete on table public.task_dependencies to authenticated;
grant insert on table public.task_comments to authenticated;

grant all on table
  public.project_milestones,
  public.task_checklist_items,
  public.task_dependencies,
  public.task_comments
  to service_role;

create policy project_milestones_select
  on public.project_milestones
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (select public.can_manage_project(project_id))
    or (
      (select public.is_project_member(project_id))
      and exists (
        select 1
        from public.projects project
        where project.id = project_id
      )
    )
    or (
      exists (
        select 1
        from public.projects project
        where project.id = project_id
          and project.client_visible
          and (select public.is_project_client(project.id))
      )
    )
  );

create policy project_milestones_write
  on public.project_milestones
  for all
  to authenticated
  using ((select public.can_manage_project(project_id)))
  with check ((select public.can_manage_project(project_id)));

create policy task_checklists_select
  on public.task_checklist_items
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.tasks task
      where task.id = task_id
        and (
          (select public.is_admin())
          or (select public.can_manage_project(task.project_id))
          or task.assignee_id = (select auth.uid())
          or (
            task.client_visible
            and (select public.is_project_client(task.project_id))
          )
        )
    )
  );

create policy task_checklists_write
  on public.task_checklist_items
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.tasks task
      where task.id = task_id
        and (
          (select public.can_manage_project(task.project_id))
          or task.assignee_id = (select auth.uid())
        )
    )
  )
  with check (
    exists (
      select 1
      from public.tasks task
      where task.id = task_id
        and (
          (select public.can_manage_project(task.project_id))
          or task.assignee_id = (select auth.uid())
        )
    )
  );

create policy task_dependencies_select
  on public.task_dependencies
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.tasks task
      where task.id = task_id
        and (
          (select public.is_admin())
          or (select public.can_manage_project(task.project_id))
          or task.assignee_id = (select auth.uid())
          or (
            task.client_visible
            and (select public.is_project_client(task.project_id))
          )
        )
    )
  );

create policy task_dependencies_write
  on public.task_dependencies
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.tasks task
      where task.id = task_id
        and (select public.can_manage_project(task.project_id))
    )
  )
  with check (
    exists (
      select 1
      from public.tasks task
      where task.id = task_id
        and (select public.can_manage_project(task.project_id))
    )
  );

create policy task_comments_select
  on public.task_comments
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.tasks task
      where task.id = task_id
        and (
          (select public.is_admin())
          or (select public.can_manage_project(task.project_id))
          or task.assignee_id = (select auth.uid())
          or (
            client_visible
            and task.client_visible
            and (select public.is_project_client(task.project_id))
          )
        )
    )
  );

create policy task_comments_insert
  on public.task_comments
  for insert
  to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1
      from public.tasks task
      where task.id = task_id
        and (
          (select public.is_admin())
          or (select public.can_manage_project(task.project_id))
          or task.assignee_id = (select auth.uid())
          or (
            client_visible
            and task.client_visible
            and (select public.is_project_client(task.project_id))
          )
        )
    )
  );

commit;
