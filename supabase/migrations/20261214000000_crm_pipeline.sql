begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.clients') is null
    or to_regclass('public.audit_logs') is null
    or to_regprocedure('public.current_user_role()') is null
    or to_regprocedure('public.is_admin()') is null
    or to_regprocedure('public.is_staff()') is null then
    raise exception 'Preflight failed: apply the foundation and Phase 3 client migrations first.';
  end if;

  if to_regclass('public.crm_leads') is not null
    or to_regclass('public.crm_opportunities') is not null
    or to_regclass('public.crm_activities') is not null then
    raise exception 'Preflight failed: CRM objects already exist; inspect migration state.';
  end if;
end;
$preflight$;

create table public.crm_leads (
  id uuid primary key default gen_random_uuid(),
  company_name text not null
    check (length(trim(company_name)) between 1 and 200),
  contact_name text
    check (contact_name is null or length(trim(contact_name)) <= 200),
  email text
    check (email is null or length(trim(email)) between 3 and 320),
  phone text
    check (phone is null or length(trim(phone)) <= 60),
  website text
    check (website is null or length(trim(website)) <= 500),
  country text
    check (country is null or length(trim(country)) <= 120),
  source text not null default 'manual'
    check (source in (
      'website', 'referral', 'linkedin', 'email', 'phone',
      'event', 'other', 'manual'
    )),
  status text not null default 'new'
    check (status in (
      'new', 'contacted', 'qualified', 'proposal_sent',
      'negotiation', 'won', 'lost'
    )),
  estimated_value_usd numeric(12, 2)
    check (estimated_value_usd is null or estimated_value_usd >= 0),
  assigned_to uuid
    references public.profiles (id) on delete set null,
  notes text
    check (notes is null or length(notes) <= 8000),
  converted_client_id uuid
    references public.clients (id) on delete set null,
  lost_reason text
    check (lost_reason is null or length(trim(lost_reason)) <= 2000),
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  updated_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    status <> 'lost' or lost_reason is not null
  ),
  check (
    status <> 'won' or converted_client_id is not null
  )
);

create unique index crm_leads_company_email_uidx
  on public.crm_leads (lower(company_name), lower(coalesce(email, '')));
create index crm_leads_status_idx
  on public.crm_leads (status);
create index crm_leads_assigned_to_idx
  on public.crm_leads (assigned_to)
  where assigned_to is not null;
create index crm_leads_created_at_idx
  on public.crm_leads (created_at desc);

create table public.crm_opportunities (
  id uuid primary key default gen_random_uuid(),
  name text not null
    check (length(trim(name)) between 1 and 200),
  lead_id uuid
    references public.crm_leads (id) on delete set null,
  client_id uuid
    references public.clients (id) on delete restrict,
  stage text not null default 'new'
    check (stage in (
      'new', 'contacted', 'discovery', 'qualified', 'proposal',
      'quotation_sent', 'negotiation', 'contract_sent', 'won', 'lost'
    )),
  expected_value numeric(12, 2)
    check (expected_value is null or expected_value >= 0),
  currency text not null default 'USD'
    check (currency ~ '^[A-Z]{3}$'),
  probability smallint
    check (probability is null or probability between 0 and 100),
  expected_close_date date,
  assigned_to uuid
    references public.profiles (id) on delete set null,
  next_action text
    check (next_action is null or length(trim(next_action)) <= 500),
  follow_up_date date,
  lost_reason text
    check (lost_reason is null or length(trim(lost_reason)) <= 2000),
  notes text
    check (notes is null or length(notes) <= 8000),
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  updated_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    stage <> 'lost' or lost_reason is not null
  )
);

create index crm_opportunities_stage_idx
  on public.crm_opportunities (stage);
create index crm_opportunities_assigned_to_idx
  on public.crm_opportunities (assigned_to)
  where assigned_to is not null;
create index crm_opportunities_follow_up_idx
  on public.crm_opportunities (follow_up_date)
  where follow_up_date is not null;
create index crm_opportunities_client_idx
  on public.crm_opportunities (client_id)
  where client_id is not null;
create index crm_opportunities_lead_idx
  on public.crm_opportunities (lead_id)
  where lead_id is not null;

create table public.crm_activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid
    references public.crm_leads (id) on delete cascade,
  opportunity_id uuid
    references public.crm_opportunities (id) on delete cascade,
  client_id uuid
    references public.clients (id) on delete restrict,
  activity_type text not null
    check (activity_type in (
      'call', 'email', 'meeting', 'note', 'follow_up', 'other'
    )),
  subject text not null
    check (length(trim(subject)) between 1 and 200),
  body text not null default ''
    check (length(body) <= 8000),
  occurred_at timestamptz not null default now(),
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  check (
    lead_id is not null
    or opportunity_id is not null
    or client_id is not null
  )
);

create index crm_activities_lead_idx
  on public.crm_activities (lead_id, occurred_at desc)
  where lead_id is not null;
create index crm_activities_opportunity_idx
  on public.crm_activities (opportunity_id, occurred_at desc)
  where opportunity_id is not null;
create index crm_activities_client_idx
  on public.crm_activities (client_id, occurred_at desc)
  where client_id is not null;

create function public.can_manage_crm()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    public.is_admin()
    or public.current_user_role() = 'manager'::public.app_role,
    false
  );
$$;

create function public.ensure_crm_assignee_is_staff()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  assignee_role public.app_role;
  assignee_status public.profile_status;
begin
  if new.assigned_to is null then
    return new;
  end if;

  select profile.role, profile.status
  into assignee_role, assignee_status
  from public.profiles as profile
  where profile.id = new.assigned_to;

  if not found
    or assignee_role not in (
      'super_admin'::public.app_role,
      'admin'::public.app_role,
      'manager'::public.app_role,
      'employee'::public.app_role
    )
    or assignee_status <> 'active'::public.profile_status then
    raise exception 'CRM records can only be assigned to active staff profiles';
  end if;

  return new;
end;
$$;

create function public.guard_crm_record_authorship()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    if tg_op = 'INSERT' then
      new.created_by := auth.uid();
    end if;
    new.updated_by := auth.uid();
  end if;

  if tg_op = 'UPDATE' and new.created_by is distinct from old.created_by then
    raise exception 'CRM record creator is immutable';
  end if;

  return new;
end;
$$;

create function public.guard_crm_activity_authorship()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    new.created_by := auth.uid();
  end if;
  return new;
end;
$$;

create function public.audit_crm_lead_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  insert into public.audit_logs (
    actor_id, action, entity_type, entity_id, old_data, new_data
  )
  values (
    auth.uid(),
    'crm.lead.status_changed',
    'crm_lead',
    new.id,
    jsonb_build_object('status', old.status),
    jsonb_build_object('status', new.status)
  );

  return new;
end;
$$;

create function public.audit_crm_opportunity_stage_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.stage is not distinct from old.stage then
    return new;
  end if;

  insert into public.audit_logs (
    actor_id, action, entity_type, entity_id, old_data, new_data
  )
  values (
    auth.uid(),
    'crm.opportunity.stage_changed',
    'crm_opportunity',
    new.id,
    jsonb_build_object('stage', old.stage),
    jsonb_build_object('stage', new.stage)
  );

  return new;
end;
$$;

create trigger crm_leads_assignee_guard
before insert or update of assigned_to on public.crm_leads
for each row
execute function public.ensure_crm_assignee_is_staff();

create trigger crm_opportunities_assignee_guard
before insert or update of assigned_to on public.crm_opportunities
for each row
execute function public.ensure_crm_assignee_is_staff();

create trigger crm_leads_authorship_guard
before insert or update on public.crm_leads
for each row
execute function public.guard_crm_record_authorship();

create trigger crm_opportunities_authorship_guard
before insert or update on public.crm_opportunities
for each row
execute function public.guard_crm_record_authorship();

create trigger crm_activities_authorship_guard
before insert on public.crm_activities
for each row
execute function public.guard_crm_activity_authorship();

create trigger crm_leads_audit_status
before update on public.crm_leads
for each row
execute function public.audit_crm_lead_status_change();

create trigger crm_opportunities_audit_stage
before update on public.crm_opportunities
for each row
execute function public.audit_crm_opportunity_stage_change();

create trigger crm_leads_set_updated_at
before update on public.crm_leads
for each row
execute function public.set_updated_at();

create trigger crm_opportunities_set_updated_at
before update on public.crm_opportunities
for each row
execute function public.set_updated_at();

alter table public.crm_leads enable row level security;
alter table public.crm_opportunities enable row level security;
alter table public.crm_activities enable row level security;

revoke all on table
  public.crm_leads,
  public.crm_opportunities,
  public.crm_activities
  from public, anon, authenticated, service_role;

grant select, insert, update on table public.crm_leads to authenticated;
grant select, insert, update on table public.crm_opportunities to authenticated;
grant select, insert on table public.crm_activities to authenticated;

grant all on table
  public.crm_leads,
  public.crm_opportunities,
  public.crm_activities
  to service_role;

create policy crm_leads_select_staff
  on public.crm_leads for select to authenticated
  using ((select public.is_staff()));

create policy crm_leads_insert_manager
  on public.crm_leads for insert to authenticated
  with check ((select public.can_manage_crm()));

create policy crm_leads_update_manager
  on public.crm_leads for update to authenticated
  using ((select public.can_manage_crm()))
  with check ((select public.can_manage_crm()));

create policy crm_opportunities_select_staff
  on public.crm_opportunities for select to authenticated
  using ((select public.is_staff()));

create policy crm_opportunities_insert_manager
  on public.crm_opportunities for insert to authenticated
  with check ((select public.can_manage_crm()));

create policy crm_opportunities_update_manager
  on public.crm_opportunities for update to authenticated
  using ((select public.can_manage_crm()))
  with check ((select public.can_manage_crm()));

create policy crm_activities_select_staff
  on public.crm_activities for select to authenticated
  using ((select public.is_staff()));

create policy crm_activities_insert_staff
  on public.crm_activities for insert to authenticated
  with check ((select public.is_staff()));

revoke all on function public.can_manage_crm()
  from public, anon, authenticated, service_role;
grant execute on function public.can_manage_crm() to authenticated;

revoke all on function public.ensure_crm_assignee_is_staff()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_crm_record_authorship()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_crm_activity_authorship()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_crm_lead_status_change()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_crm_opportunity_stage_change()
  from public, anon, authenticated, service_role;

commit;
