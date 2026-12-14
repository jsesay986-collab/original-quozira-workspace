begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.clients') is null
    or to_regclass('public.audit_logs') is null
    or to_regclass('public.crm_leads') is null
    or to_regclass('public.crm_opportunities') is null
    or to_regprocedure('public.current_user_role()') is null
    or to_regprocedure('public.is_staff()') is null
    or to_regprocedure('public.can_manage_crm()') is null then
    raise exception 'Preflight failed: apply the foundation, Phase 3 client and CRM pipeline migrations first.';
  end if;

  if to_regclass('public.crm_contracts') is not null
    or to_regclass('public.crm_contract_sequences') is not null then
    raise exception 'Preflight failed: contract objects already exist; inspect migration state.';
  end if;
end;
$preflight$;

create table public.crm_contract_sequences (
  document_type text primary key
    check (document_type in ('contract')),
  prefix text not null
    check (length(trim(prefix)) between 1 and 20),
  current_number bigint not null default 0
    check (current_number >= 0)
);

insert into public.crm_contract_sequences (document_type, prefix)
values ('contract', 'CTR');

create table public.crm_contracts (
  id uuid primary key default gen_random_uuid(),
  contract_number text not null unique
    check (length(trim(contract_number)) between 3 and 40),
  title text not null
    check (length(trim(title)) between 1 and 200),
  client_id uuid not null
    references public.clients (id) on delete restrict,
  lead_id uuid
    references public.crm_leads (id) on delete set null,
  opportunity_id uuid
    references public.crm_opportunities (id) on delete set null,
  version integer not null default 1
    check (version >= 1),
  status text not null default 'draft'
    check (status in (
      'draft', 'internal_review', 'approved', 'sent',
      'awaiting_signature', 'signed', 'active', 'expiring',
      'renewed', 'suspended', 'terminated'
    )),
  start_date date,
  end_date date,
  contract_value numeric(14, 2)
    check (contract_value is null or contract_value >= 0),
  currency text not null default 'USD'
    check (currency ~ '^[A-Z]{3}$'),
  billing_cycle text
    check (
      billing_cycle is null
      or billing_cycle in ('one_time', 'weekly', 'monthly', 'quarterly', 'yearly')
    ),
  signed_at timestamptz,
  renewal_date date,
  cancellation_notice_days integer
    check (
      cancellation_notice_days is null
      or cancellation_notice_days between 0 and 365
    ),
  notes text
    check (notes is null or length(notes) <= 8000),
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  updated_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    end_date is null or start_date is null or end_date >= start_date
  ),
  check (
    status not in ('signed', 'active', 'expiring', 'renewed')
    or signed_at is not null
  )
);

create index crm_contracts_client_idx
  on public.crm_contracts (client_id, status);
create index crm_contracts_status_idx
  on public.crm_contracts (status);
create index crm_contracts_end_date_idx
  on public.crm_contracts (end_date)
  where end_date is not null;
create index crm_contracts_opportunity_idx
  on public.crm_contracts (opportunity_id)
  where opportunity_id is not null;
create index crm_contracts_lead_idx
  on public.crm_contracts (lead_id)
  where lead_id is not null;

create function public.next_contract_number()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_number bigint;
begin
  update public.crm_contract_sequences
  set current_number = current_number + 1
  where document_type = 'contract'
  returning current_number into next_number;

  if next_number is null then
    raise exception 'Contract numbering sequence is not initialized';
  end if;

  return 'CTR-' || to_char(now(), 'YYYY') || '-' || lpad(next_number::text, 5, '0');
end;
$$;

create function public.ensure_contract_signed_metadata()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('signed', 'active', 'expiring', 'renewed')
    and new.signed_at is null then
    new.signed_at := now();
  end if;

  return new;
end;
$$;

create function public.audit_crm_contract_status_change()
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
    'crm.contract.status_changed',
    'crm_contract',
    new.id,
    jsonb_build_object('status', old.status),
    jsonb_build_object('status', new.status)
  );

  return new;
end;
$$;

create function public.guard_crm_contract_authorship()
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

  if tg_op = 'UPDATE' then
    if new.created_by is distinct from old.created_by then
      raise exception 'CRM contract creator is immutable';
    end if;
    if new.contract_number is distinct from old.contract_number then
      raise exception 'Contract number is immutable';
    end if;
    if new.version < old.version then
      raise exception 'Contract version cannot decrease';
    end if;
  end if;

  return new;
end;
$$;

create trigger crm_contracts_signed_metadata
before insert or update on public.crm_contracts
for each row
execute function public.ensure_contract_signed_metadata();

create trigger crm_contracts_authorship_guard
before insert or update on public.crm_contracts
for each row
execute function public.guard_crm_contract_authorship();

create trigger crm_contracts_audit_status
before update on public.crm_contracts
for each row
execute function public.audit_crm_contract_status_change();

create trigger crm_contracts_set_updated_at
before update on public.crm_contracts
for each row
execute function public.set_updated_at();

alter table public.crm_contracts enable row level security;
alter table public.crm_contract_sequences enable row level security;

revoke all on table public.crm_contracts
  from public, anon, authenticated, service_role;
revoke all on table public.crm_contract_sequences
  from public, anon, authenticated, service_role;

grant select, insert, update on table public.crm_contracts to authenticated;
grant all on table public.crm_contracts to service_role;
grant all on table public.crm_contract_sequences to service_role;

create policy crm_contracts_select_staff
  on public.crm_contracts for select to authenticated
  using ((select public.is_staff()));

create policy crm_contracts_insert_manager
  on public.crm_contracts for insert to authenticated
  with check ((select public.can_manage_crm()));

create policy crm_contracts_update_manager
  on public.crm_contracts for update to authenticated
  using ((select public.can_manage_crm()))
  with check ((select public.can_manage_crm()));

revoke all on function public.next_contract_number()
  from public, anon, authenticated, service_role;
grant execute on function public.next_contract_number() to authenticated;

revoke all on function public.ensure_contract_signed_metadata()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_crm_contract_status_change()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_crm_contract_authorship()
  from public, anon, authenticated, service_role;

commit;
