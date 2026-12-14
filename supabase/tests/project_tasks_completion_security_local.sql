begin;

do $guard$
begin
  if coalesce(current_setting('project_tasks_completion.local_only_test', true), '') <> 'on' then
    raise exception 'This rollback-only project/task test is restricted to the local PGlite runner.';
  end if;
end;
$guard$;

create temporary table project_tasks_test_results (
  test_name text primary key,
  passed boolean not null
);

insert into auth.users (id, email) values
  ('50000000-0000-0000-0000-000000000001', 'project-admin@example.test'),
  ('50000000-0000-0000-0000-000000000002', 'project-manager@example.test'),
  ('50000000-0000-0000-0000-000000000003', 'project-employee@example.test'),
  ('50000000-0000-0000-0000-000000000004', 'project-client@example.test');

insert into public.profiles (id, email, role, status) values
  ('50000000-0000-0000-0000-000000000001', 'project-admin@example.test', 'admin', 'active'),
  ('50000000-0000-0000-0000-000000000002', 'project-manager@example.test', 'manager', 'active'),
  ('50000000-0000-0000-0000-000000000003', 'project-employee@example.test', 'employee', 'active'),
  ('50000000-0000-0000-0000-000000000004', 'project-client@example.test', 'client', 'active');

insert into public.clients (id, company_name) values
  ('60000000-0000-0000-0000-000000000001', 'Project Test Client');

insert into public.client_users (client_id, user_id) values
  ('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000004');

insert into public.staff_assignments (
  employee_id, client_id, assignment_role, assigned_by
) values (
  '50000000-0000-0000-0000-000000000003',
  '60000000-0000-0000-0000-000000000001',
  'employee',
  '50000000-0000-0000-0000-000000000001'
);

insert into public.projects (
  id, client_id, name, status, client_visible,
  project_code, budget_total, revenue_expected, cost_incurred
) values (
  '70000000-0000-0000-0000-000000000001',
  '60000000-0000-0000-0000-000000000001',
  '[TEST] Project',
  'active',
  true,
  'PROJ-1',
  1000,
  1500,
  100
);

insert into public.project_members (project_id, user_id) values
  ('70000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000003');

insert into public.tasks (
  id, project_id, title, status, assignee_id, client_visible,
  recurrence_rule
) values
  ('80000000-0000-0000-0000-000000000001',
   '70000000-0000-0000-0000-000000000001',
   '[TEST] First task', 'todo',
   '50000000-0000-0000-0000-000000000003', true, 'weekly'),
  ('80000000-0000-0000-0000-000000000002',
   '70000000-0000-0000-0000-000000000001',
   '[TEST] Dependency task', 'todo',
   '50000000-0000-0000-0000-000000000003', true, null);

insert into public.project_milestones (
  project_id, name, description, status, created_by
) values (
  '70000000-0000-0000-0000-000000000001',
  '[TEST] Milestone',
  'Synthetic milestone',
  'pending',
  '50000000-0000-0000-0000-000000000001'
);

insert into public.task_checklist_items (task_id, title, sort_order)
values ('80000000-0000-0000-0000-000000000001', '[TEST] Checklist', 0);

insert into public.task_dependencies (
  task_id, depends_on_task_id, created_by
) values (
  '80000000-0000-0000-0000-000000000002',
  '80000000-0000-0000-0000-000000000001',
  '50000000-0000-0000-0000-000000000001'
);

insert into public.task_comments (
  task_id, author_id, body, client_visible
) values (
  '80000000-0000-0000-0000-000000000001',
  '50000000-0000-0000-0000-000000000001',
  '[TEST] Client-visible comment',
  true
);

insert into project_tasks_test_results (test_name, passed) values
  ('Project planning fields exist', exists (
    select 1
    from pg_catalog.pg_attribute
    where attrelid = 'public.projects'::regclass
      and attname in ('project_code', 'budget_total', 'revenue_expected', 'cost_incurred')
  )),
  ('Task recurrence fields exist', exists (
    select 1
    from pg_catalog.pg_attribute
    where attrelid = 'public.tasks'::regclass
      and attname in ('recurrence_rule', 'recurrence_end_date')
  )),
  ('Milestone table is present', to_regclass('public.project_milestones') is not null),
  ('Checklist table is present', to_regclass('public.task_checklist_items') is not null),
  ('Dependency table is present', to_regclass('public.task_dependencies') is not null),
  ('Comment table is present', to_regclass('public.task_comments') is not null),
  ('Milestone data remains synthetic', exists (
    select 1
    from public.project_milestones
    where name = '[TEST] Milestone'
  )),
  ('Checklist data remains synthetic', exists (
    select 1
    from public.task_checklist_items
    where title = '[TEST] Checklist'
  )),
  ('Dependency is valid', exists (
    select 1
    from public.task_dependencies
    where task_id = '80000000-0000-0000-0000-000000000002'
      and depends_on_task_id = '80000000-0000-0000-0000-000000000001'
  )),
  ('Client-visible comment is retained', exists (
    select 1
    from public.task_comments
    where body = '[TEST] Client-visible comment'
      and client_visible
  ));

select test_name, passed
from project_tasks_test_results
order by test_name;

rollback;
