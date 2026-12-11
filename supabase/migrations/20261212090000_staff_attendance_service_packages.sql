begin;

do $preflight$
begin
  if to_regclass('public.client_subscriptions') is null
    or to_regclass('public.time_entries') is null
    or to_regclass('public.projects') is null
    or to_regclass('public.tasks') is null
    or to_regclass('public.invoices') is null
    or to_regclass('public.invoice_items') is null
    or to_regclass('public.invoice_payment_claims') is null
    or to_regclass('public.staff_assignments') is null
    or to_regclass('public.notifications') is null
    or to_regclass('public.notification_preferences') is null
    or to_regprocedure('public.has_finance_access(text)') is null
    or to_regprocedure('public.profile_is_assigned_to_client(uuid,uuid)') is null then
    raise exception
      'Preflight failed: apply and verify the client, Phase 4, finance, invoice-claims and notification migrations first.';
  end if;
end;
$preflight$;

alter table public.client_subscriptions
  add column billing_cycle text not null default 'monthly'
    check (billing_cycle in ('monthly', 'one_time')),
  add column activation_invoice_id uuid unique
    references public.invoices (id) on delete restrict,
  add column assigned_agent_id uuid
    references public.profiles (id) on delete restrict;

alter table public.time_entries
  alter column hours type numeric(8,4) using hours::numeric(8,4);

create table public.staff_attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles (id) on delete restrict,
  clocked_in_at timestamptz not null default clock_timestamp(),
  clocked_out_at timestamptz,
  created_at timestamptz not null default now(),
  check (clocked_out_at is null or clocked_out_at >= clocked_in_at)
);

create unique index staff_attendance_one_open_session_uidx
  on public.staff_attendance_sessions (employee_id)
  where clocked_out_at is null;
create index staff_attendance_employee_started_idx
  on public.staff_attendance_sessions (employee_id, clocked_in_at desc);

create table public.staff_work_timers (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles (id) on delete restrict,
  subscription_id uuid not null,
  client_id uuid not null references public.clients (id) on delete restrict,
  project_id uuid,
  task_id uuid,
  description text not null default ''
    check (length(description) <= 2000),
  started_at timestamptz not null default clock_timestamp(),
  created_at timestamptz not null default now(),
  foreign key (subscription_id, client_id)
    references public.client_subscriptions (id, client_id) on delete restrict,
  foreign key (project_id, client_id)
    references public.projects (id, client_id) on delete restrict,
  foreign key (task_id, project_id)
    references public.tasks (id, project_id) on delete restrict,
  check (task_id is null or project_id is not null)
);

create unique index staff_work_timers_one_active_per_employee_uidx
  on public.staff_work_timers (employee_id);
create index staff_work_timers_client_idx
  on public.staff_work_timers (client_id, started_at desc);

alter table public.staff_attendance_sessions enable row level security;
alter table public.staff_work_timers enable row level security;

revoke all on table public.staff_attendance_sessions,
  public.staff_work_timers from public, anon, authenticated, service_role;
grant select on table public.staff_attendance_sessions,
  public.staff_work_timers to authenticated;
grant all on table public.staff_attendance_sessions,
  public.staff_work_timers to service_role;

create policy staff_attendance_sessions_select_own_or_admin
  on public.staff_attendance_sessions
  for select to authenticated
  using (
    employee_id = (select auth.uid())
    or (select public.is_admin())
  );

create policy staff_work_timers_select_own_or_admin
  on public.staff_work_timers
  for select to authenticated
  using (
    employee_id = (select auth.uid())
    or (select public.is_admin())
  );

create function public.start_staff_attendance()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  session_id uuid;
begin
  if actor_id is null or not exists (
    select 1
    from public.profiles as profile
    where profile.id = actor_id
      and profile.status = 'active'::public.profile_status
      and profile.role <> 'client'::public.app_role
  ) then
    raise exception 'Active staff access is required to start attendance';
  end if;

  insert into public.staff_attendance_sessions (employee_id)
  values (actor_id)
  returning id into session_id;

  return session_id;
end;
$$;

create function public.end_staff_attendance(target_session_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  ended_at_value timestamptz;
begin
  if actor_id is null then
    raise exception 'Sign in before ending attendance';
  end if;

  if exists (
    select 1
    from public.staff_work_timers as timer
    where timer.employee_id = actor_id
  ) then
    raise exception 'Stop the billable work timer before going offline';
  end if;

  update public.staff_attendance_sessions
  set clocked_out_at = clock_timestamp()
  where id = target_session_id
    and employee_id = actor_id
    and clocked_out_at is null
  returning clocked_out_at into ended_at_value;

  if ended_at_value is null then
    raise exception 'The active attendance session could not be found';
  end if;

  return ended_at_value;
end;
$$;

create function public.start_staff_work_timer(
  target_subscription_id uuid,
  target_project_id uuid default null,
  target_task_id uuid default null,
  target_description text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  actor_role public.app_role;
  actor_status public.profile_status;
  client_id_value uuid;
  subscription_status text;
  subscription_start date;
  subscription_end date;
  assigned_agent uuid;
  project_client_id uuid;
  project_manager_id uuid;
  timer_id uuid;
begin
  if actor_id is null then
    raise exception 'Sign in before starting a work timer';
  end if;

  select profile.role, profile.status
  into actor_role, actor_status
  from public.profiles as profile
  where profile.id = actor_id;

  if not found
    or actor_status <> 'active'::public.profile_status
    or actor_role not in (
      'manager'::public.app_role,
      'employee'::public.app_role
    ) then
    raise exception 'Active manager or employee access is required to track billable work';
  end if;

  if not exists (
    select 1
    from public.staff_attendance_sessions as attendance
    where attendance.employee_id = actor_id
      and attendance.clocked_out_at is null
  ) then
    raise exception 'Go online before starting a billable work timer';
  end if;

  select subscription.client_id, subscription.status,
    subscription.start_date, subscription.end_date,
    subscription.assigned_agent_id
  into client_id_value, subscription_status,
    subscription_start, subscription_end, assigned_agent
  from public.client_subscriptions as subscription
  where subscription.id = target_subscription_id;

  if not found
    or subscription_status <> 'active'
    or subscription_start > current_date
    or (subscription_end is not null and subscription_end < current_date) then
    raise exception 'Choose an active, paid service package that covers today';
  end if;

  if not public.profile_is_assigned_to_client(actor_id, client_id_value) then
    raise exception 'You must be assigned to this client before tracking service time';
  end if;
  if assigned_agent is not null and assigned_agent <> actor_id then
    raise exception 'This service package is assigned to another agent';
  end if;

  if target_project_id is not null then
    select project.client_id, project.manager_id
    into project_client_id, project_manager_id
    from public.projects as project
    where project.id = target_project_id;

    if not found
      or project_client_id <> client_id_value
      or not (
        project_manager_id = actor_id
        or public.is_project_member(target_project_id)
      ) then
      raise exception 'Choose a project assigned to you for this client';
    end if;
  end if;

  if target_task_id is not null and not exists (
    select 1
    from public.tasks as task
    where task.id = target_task_id
      and task.project_id = target_project_id
      and (
        task.assignee_id = actor_id
        or public.can_manage_project(target_project_id)
      )
  ) then
    raise exception 'Choose a task assigned to you or managed by you';
  end if;

  if target_description is null or length(target_description) > 2000 then
    raise exception 'The work description must be 2000 characters or fewer';
  end if;

  insert into public.staff_work_timers (
    employee_id,
    subscription_id,
    client_id,
    project_id,
    task_id,
    description
  )
  values (
    actor_id,
    target_subscription_id,
    client_id_value,
    target_project_id,
    target_task_id,
    trim(target_description)
  )
  returning id into timer_id;

  return timer_id;
end;
$$;

create function public.stop_staff_work_timer(target_timer_id uuid)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  timer public.staff_work_timers%rowtype;
  ended_at_value timestamptz := clock_timestamp();
  segment_start timestamptz;
  segment_end timestamptz;
  next_day timestamptz;
  segment_hours numeric(8,4);
  total_hours numeric(10,4) := 0;
  work_date_value date;
begin
  if actor_id is null then
    raise exception 'Sign in before stopping a work timer';
  end if;

  select *
  into timer
  from public.staff_work_timers
  where id = target_timer_id
    and employee_id = actor_id
  for update;

  if not found then
    raise exception 'The active work timer could not be found';
  end if;

  if not exists (
    select 1
    from public.staff_attendance_sessions as attendance
    where attendance.employee_id = actor_id
      and attendance.clocked_out_at is null
  ) then
    raise exception 'Go online before stopping the billable work timer';
  end if;

  if ended_at_value <= timer.started_at then
    raise exception 'The timer duration must be greater than zero';
  end if;

  segment_start := timer.started_at;
  while segment_start < ended_at_value loop
    next_day :=
      (date_trunc('day', segment_start at time zone 'UTC') + interval '1 day')
      at time zone 'UTC';
    segment_end := least(ended_at_value, next_day);
    work_date_value := (segment_start at time zone 'UTC')::date;
    segment_hours := round(
      extract(epoch from (segment_end - segment_start))::numeric / 3600,
      4
    );

    if segment_hours > 0 then
      insert into public.time_entries (
        employee_id,
        client_id,
        subscription_id,
        project_id,
        task_id,
        work_date,
        hours,
        description,
        billable
      )
      values (
        timer.employee_id,
        timer.client_id,
        timer.subscription_id,
        timer.project_id,
        timer.task_id,
        work_date_value,
        segment_hours,
        timer.description,
        true
      );
      total_hours := total_hours + segment_hours;
    end if;

    segment_start := segment_end;
  end loop;

  if total_hours = 0 then
    raise exception 'The timer ran for less than the minimum recordable duration';
  end if;

  delete from public.staff_work_timers
  where id = timer.id
    and employee_id = actor_id;

  return total_hours;
end;
$$;

create function public.ensure_subscription_invoice_activation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
    and new.activation_invoice_id is distinct from old.activation_invoice_id then
    raise exception 'A service package invoice link cannot be changed';
  end if;

  if tg_op = 'UPDATE'
    and old.activation_invoice_id is not null
    and (
      new.hours_per_month is distinct from old.hours_per_month
      or new.hourly_rate_usd is distinct from old.hourly_rate_usd
      or new.start_date is distinct from old.start_date
      or new.end_date is distinct from old.end_date
      or new.billing_cycle is distinct from old.billing_cycle
      or new.assigned_agent_id is distinct from old.assigned_agent_id
    ) then
    raise exception 'Invoice-linked service package terms cannot be edited';
  end if;

  if new.assigned_agent_id is not null
    and not public.profile_is_assigned_to_client(
      new.assigned_agent_id,
      new.client_id
    ) then
    raise exception 'Assigned agents must be active staff assigned to this client';
  end if;

  if tg_op = 'UPDATE'
    and old.status = 'active'
    and new.status <> 'active'
    and exists (
      select 1
      from public.staff_work_timers as timer
      where timer.subscription_id = old.id
    ) then
    raise exception 'Stop active work timers before changing this service package status';
  end if;

  if new.activation_invoice_id is not null
    and new.status = 'active'
    and not exists (
      select 1
      from public.invoices as invoice
      where invoice.id = new.activation_invoice_id
        and invoice.status = 'paid'
        and invoice.balance_due = 0
    ) then
    raise exception 'The service package can only be activated after its invoice is fully paid';
  end if;

  return new;
end;
$$;

create trigger client_subscriptions_invoice_activation_guard
before insert or update of
  status, activation_invoice_id, hours_per_month, hourly_rate_usd,
  start_date, end_date, billing_cycle, assigned_agent_id
on public.client_subscriptions
for each row
execute function public.ensure_subscription_invoice_activation();

create function public.activate_paid_service_package()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'paid' and new.balance_due = 0 then
    update public.client_subscriptions
    set status = 'active'
    where activation_invoice_id = new.id
      and status = 'paused';
  end if;

  return new;
end;
$$;

create trigger invoices_activate_paid_service_package
after insert or update of status, balance_due
on public.invoices
for each row
execute function public.activate_paid_service_package();

create function public.create_client_service_package_invoice(
  target_client_id uuid,
  target_service_id uuid,
  target_hours numeric,
  target_billing_cycle text,
  target_start_date date,
  target_end_date date,
  target_due_date date,
  target_agent_id uuid,
  target_number_prefix text default null
)
returns table (
  subscription_id uuid,
  invoice_id uuid,
  invoice_number text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  service_name_value text;
  hourly_rate_value numeric(12,2);
  total_value numeric(12,2);
  document_number text;
  agent_role public.app_role;
  new_subscription_id uuid;
  new_invoice_id uuid;
begin
  if actor_id is null
    or not public.is_admin()
    or not public.has_finance_access('full') then
    raise exception 'Administrator AAL2 full finance access is required to create an invoiced service package';
  end if;

  if target_hours is null or target_hours <= 0 or target_hours > 999999.99 then
    raise exception 'Service hours must be greater than zero and within the supported range';
  end if;

  if target_billing_cycle not in ('monthly', 'one_time') then
    raise exception 'Choose a supported service billing cycle';
  end if;

  if target_start_date < current_date
    or (target_end_date is not null and target_end_date < target_start_date)
    or target_due_date < current_date then
    raise exception 'Choose valid service and invoice dates';
  end if;

  if target_billing_cycle = 'monthly'
    and (
      target_end_date is null
      or date_trunc('month', target_end_date::timestamp)
        <> date_trunc('month', target_start_date::timestamp)
    ) then
    raise exception 'Monthly service packages must end within the invoiced calendar month';
  end if;

  if not exists (
    select 1
    from public.client_staff_details as client_details
    where client_details.client_id = target_client_id
      and client_details.status = 'active'
  ) then
    raise exception 'Choose an active client company';
  end if;

  select service.name, service.hourly_rate_usd
  into service_name_value, hourly_rate_value
  from public.services as service
  where service.id = target_service_id
    and service.active
    and service.hourly_rate_usd > 0;

  if not found then
    raise exception 'Choose an active service with an approved non-zero hourly rate';
  end if;

  select profile.role
  into agent_role
  from public.profiles as profile
  where profile.id = target_agent_id
    and profile.status = 'active'::public.profile_status
    and profile.role in (
      'manager'::public.app_role,
      'employee'::public.app_role
    );

  if not found then
    raise exception 'Choose an active manager or employee to assign to this service';
  end if;

  total_value := round(target_hours * hourly_rate_value, 2);
  if total_value <= 0 then
    raise exception 'The service package invoice total must be greater than zero';
  end if;

  document_number := public.next_finance_document_number(
    'invoice',
    target_number_prefix
  );

  insert into public.invoices (
    invoice_number,
    client_id,
    status,
    issue_date,
    due_date,
    currency,
    subtotal,
    tax_total,
    total,
    amount_paid,
    balance_due,
    notes,
    created_by,
    updated_by
  )
  values (
    document_number,
    target_client_id,
    'sent',
    current_date,
    target_due_date,
    'USD',
    total_value,
    0,
    total_value,
    0,
    total_value,
    'Service package: ' || service_name_value || ' (' ||
      target_hours::text || ' hours, ' || target_billing_cycle || ')',
    actor_id,
    actor_id
  )
  returning id into new_invoice_id;

  if not public.profile_is_assigned_to_client(target_agent_id, target_client_id) then
    insert into public.staff_assignments (
      employee_id,
      client_id,
      assignment_role,
      assigned_by
    )
    values (
      target_agent_id,
      target_client_id,
      agent_role::text,
      actor_id
    );
  end if;

  insert into public.client_subscriptions (
    client_id,
    service_id,
    hours_per_month,
    hourly_rate_usd,
    start_date,
    end_date,
    status,
    billing_cycle,
    activation_invoice_id,
    assigned_agent_id
  )
  values (
    target_client_id,
    target_service_id,
    target_hours,
    hourly_rate_value,
    target_start_date,
    target_end_date,
    'paused',
    target_billing_cycle,
    new_invoice_id,
    target_agent_id
  )
  returning id into new_subscription_id;

  insert into public.invoice_items (
    invoice_id,
    description,
    quantity,
    unit_price,
    line_total,
    sort_order
  )
  values (
    new_invoice_id,
    service_name_value || ' service package — ' ||
      target_hours::text || ' hours (' || target_billing_cycle || ')',
    target_hours,
    hourly_rate_value,
    total_value,
    0
  );

  return query
  select new_subscription_id, new_invoice_id, document_number;
end;
$$;

drop function public.client_monthly_service_usage(date);

create function public.client_monthly_service_usage(target_month date)
returns table (
  subscription_id uuid,
  service_id uuid,
  service_name text,
  hours_per_month numeric,
  billing_cycle text,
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
  subscriptions as (
    select
      subscription.id,
      subscription.client_id,
      subscription.service_id,
      subscription.hours_per_month,
      subscription.billing_cycle,
      subscription.start_date
    from public.client_subscriptions as subscription
    cross join month_window
    where subscription.client_id in (select public.user_client_ids())
      and subscription.status = 'active'
      and subscription.start_date < month_window.next_month
      and (subscription.end_date is null or subscription.end_date >= month_window.month_start)
  ),
  usage as (
    select
      entry.subscription_id,
      sum(entry.hours) as hours_used
    from public.time_entries as entry
    join subscriptions
      on subscriptions.id = entry.subscription_id
    cross join month_window
    where entry.billable
      and entry.work_date >= case
        when subscriptions.billing_cycle = 'one_time' then subscriptions.start_date
        else month_window.month_start
      end
      and entry.work_date < month_window.next_month
    group by entry.subscription_id
  )
  select
    subscription.id,
    subscription.service_id,
    service.name,
    subscription.hours_per_month,
    subscription.billing_cycle,
    coalesce(usage.hours_used, 0)::numeric,
    greatest(
      subscription.hours_per_month - coalesce(usage.hours_used, 0),
      0
    )::numeric
  from subscriptions as subscription
  join public.services as service
    on service.id = subscription.service_id
  left join usage
    on usage.subscription_id = subscription.id
  where public.current_user_role() = 'client'::public.app_role
  order by service.name, subscription.id;
$$;

alter table public.notifications
  drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check check (type in (
    'ticket_created',
    'ticket_updated',
    'ticket_comment',
    'work_request_created',
    'work_request_updated',
    'chat_message',
    'assignment',
    'invoice_issued'
  ));

alter table public.notification_preferences
  add column billing_updates boolean not null default true;

create function public.notify_client_of_sent_invoice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'sent'
    and (tg_op = 'INSERT' or old.status is distinct from 'sent') then
    insert into public.notifications (
      recipient_id,
      type,
      title,
      body,
      entity_type,
      entity_id
    )
    select
      membership.user_id,
      'invoice_issued',
      'New invoice available',
      'Invoice ' || new.invoice_number || ' is ready in your Billing workspace.',
      'invoice',
      new.id
    from public.client_users as membership
    left join public.notification_preferences as preference
      on preference.recipient_id = membership.user_id
    where membership.client_id = new.client_id
      and coalesce(preference.in_app_enabled, true)
      and coalesce(preference.billing_updates, true);
  end if;

  return new;
end;
$$;

create trigger invoices_notify_client_of_sent
after insert or update of status
on public.invoices
for each row
execute function public.notify_client_of_sent_invoice();

revoke all on function public.start_staff_attendance()
  from public, anon;
revoke all on function public.end_staff_attendance(uuid)
  from public, anon;
revoke all on function public.start_staff_work_timer(uuid,uuid,uuid,text)
  from public, anon;
revoke all on function public.stop_staff_work_timer(uuid)
  from public, anon;
revoke all on function public.create_client_service_package_invoice(
  uuid,uuid,numeric,text,date,date,date,uuid,text
) from public, anon;
revoke all on function public.client_monthly_service_usage(date)
  from public, anon;
grant execute on function public.start_staff_attendance()
  to authenticated;
grant execute on function public.end_staff_attendance(uuid)
  to authenticated;
grant execute on function public.start_staff_work_timer(uuid,uuid,uuid,text)
  to authenticated;
grant execute on function public.stop_staff_work_timer(uuid)
  to authenticated;
grant execute on function public.create_client_service_package_invoice(
  uuid,uuid,numeric,text,date,date,date,uuid,text
) to authenticated;
grant execute on function public.client_monthly_service_usage(date)
  to authenticated;

commit;
