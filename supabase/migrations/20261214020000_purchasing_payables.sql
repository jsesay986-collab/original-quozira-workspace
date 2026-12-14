begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.audit_logs') is null
    or to_regprocedure('public.current_user_role()') is null
    or to_regprocedure('public.is_staff()') is null
    or to_regprocedure('public.is_admin()') is null
    or to_regprocedure('public.has_finance_access(text)') is null then
    raise exception 'Preflight failed: apply the foundation, client and finance-access migrations first.';
  end if;

  if to_regclass('public.suppliers') is not null
    or to_regclass('public.supplier_payment_details') is not null
    or to_regclass('public.purchase_requests') is not null
    or to_regclass('public.supplier_bills') is not null
    or to_regclass('public.supplier_payments') is not null
    or to_regclass('public.purchasing_sequences') is not null then
    raise exception 'Preflight failed: purchasing objects already exist; inspect migration state.';
  end if;
end;
$preflight$;

create table public.purchasing_sequences (
  document_type text primary key
    check (document_type in ('purchase_request')),
  prefix text not null
    check (length(trim(prefix)) between 1 and 20),
  current_number bigint not null default 0
    check (current_number >= 0)
);

insert into public.purchasing_sequences (document_type, prefix)
values ('purchase_request', 'PR');

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null
    check (length(trim(name)) between 1 and 200),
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
  currency text not null default 'USD'
    check (currency ~ '^[A-Z]{3}$'),
  payment_terms text
    check (payment_terms is null or length(trim(payment_terms)) <= 500),
  status text not null default 'active'
    check (status in ('active', 'inactive')),
  notes text
    check (notes is null or length(notes) <= 8000),
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  updated_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index suppliers_name_lower_uidx
  on public.suppliers (lower(name));
create index suppliers_status_idx
  on public.suppliers (status);

create table public.supplier_payment_details (
  supplier_id uuid primary key
    references public.suppliers (id) on delete restrict,
  bank_name text
    check (bank_name is null or length(trim(bank_name)) <= 200),
  account_name text
    check (account_name is null or length(trim(account_name)) <= 200),
  account_number text
    check (account_number is null or length(trim(account_number)) <= 100),
  iban text
    check (iban is null or length(trim(iban)) <= 100),
  swift_bic text
    check (swift_bic is null or length(trim(swift_bic)) <= 20),
  notes text
    check (notes is null or length(notes) <= 2000),
  updated_by uuid
    references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    bank_name is not null
    or account_name is not null
    or account_number is not null
    or iban is not null
  )
);

create table public.purchase_requests (
  id uuid primary key default gen_random_uuid(),
  request_number text not null unique
    check (length(trim(request_number)) between 3 and 40),
  requester_id uuid not null
    references public.profiles (id) on delete restrict,
  department text
    check (department is null or length(trim(department)) <= 120),
  description text not null
    check (length(trim(description)) between 1 and 2000),
  quantity numeric(10, 2)
    check (quantity is null or quantity > 0),
  estimated_cost numeric(14, 2)
    check (estimated_cost is null or estimated_cost >= 0),
  currency text not null default 'USD'
    check (currency ~ '^[A-Z]{3}$'),
  business_reason text not null
    check (length(trim(business_reason)) between 1 and 2000),
  urgency text not null default 'normal'
    check (urgency in ('low', 'normal', 'high', 'urgent')),
  preferred_supplier_id uuid
    references public.suppliers (id) on delete set null,
  status text not null default 'draft'
    check (status in (
      'draft', 'submitted', 'pending_manager', 'pending_finance',
      'approved', 'rejected', 'ordered', 'received', 'closed'
    )),
  decided_by uuid
    references public.profiles (id) on delete set null,
  decided_at timestamptz,
  decision_note text
    check (decision_note is null or length(trim(decision_note)) <= 2000),
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  updated_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    status <> 'rejected'
    or (decision_note is not null and length(trim(decision_note)) > 0)
  ),
  check (
    status not in ('approved', 'ordered', 'received', 'closed', 'rejected')
    or decided_by is not null
  )
);

create index purchase_requests_status_idx
  on public.purchase_requests (status);
create index purchase_requests_requester_idx
  on public.purchase_requests (requester_id, status);

create table public.supplier_bills (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null
    references public.suppliers (id) on delete restrict,
  bill_reference text not null
    check (length(trim(bill_reference)) between 1 and 100),
  purchase_request_id uuid
    references public.purchase_requests (id) on delete set null,
  category text
    check (category is null or length(trim(category)) <= 120),
  amount numeric(14, 2) not null
    check (amount > 0),
  currency text not null default 'USD'
    check (currency ~ '^[A-Z]{3}$'),
  issue_date date not null,
  due_date date not null,
  amount_paid numeric(14, 2) not null default 0
    check (amount_paid >= 0 and amount_paid <= amount),
  status text not null default 'draft'
    check (status in (
      'draft', 'pending_approval', 'approved',
      'partially_paid', 'paid', 'void'
    )),
  notes text
    check (notes is null or length(notes) <= 8000),
  approved_by uuid
    references public.profiles (id) on delete set null,
  approved_at timestamptz,
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  updated_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (due_date >= issue_date),
  check (
    status <> 'paid' or amount_paid >= amount
  ),
  check (
    status <> 'partially_paid'
    or (amount_paid > 0 and amount_paid < amount)
  ),
  check (
    status not in ('approved', 'partially_paid', 'paid')
    or approved_by is not null
  )
);

create unique index supplier_bills_supplier_reference_uidx
  on public.supplier_bills (supplier_id, lower(bill_reference));
create index supplier_bills_status_due_idx
  on public.supplier_bills (status, due_date);
create index supplier_bills_supplier_idx
  on public.supplier_bills (supplier_id);

create table public.supplier_payments (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null
    references public.suppliers (id) on delete restrict,
  bill_id uuid
    references public.supplier_bills (id) on delete set null,
  amount numeric(14, 2) not null
    check (amount > 0),
  currency text not null default 'USD'
    check (currency ~ '^[A-Z]{3}$'),
  paid_on date not null,
  method text not null
    check (method in (
      'bank_transfer', 'card', 'mobile_money', 'cash', 'cheque', 'other'
    )),
  reference text
    check (reference is null or length(reference) <= 300),
  notes text
    check (notes is null or length(notes) <= 2000),
  recorded_by uuid not null
    references public.profiles (id) on delete restrict,
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  updated_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index supplier_payments_supplier_idx
  on public.supplier_payments (supplier_id, paid_on desc);
create index supplier_payments_bill_idx
  on public.supplier_payments (bill_id)
  where bill_id is not null;

create function public.can_manage_purchasing()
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

create function public.next_purchase_request_number()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_number bigint;
begin
  update public.purchasing_sequences
  set current_number = current_number + 1
  where document_type = 'purchase_request'
  returning current_number into next_number;

  if next_number is null then
    raise exception 'Purchase request numbering sequence is not initialized';
  end if;

  return 'PR-' || to_char(now(), 'YYYY') || '-' || lpad(next_number::text, 5, '0');
end;
$$;

create function public.ensure_purchase_request_decision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('approved', 'ordered', 'received', 'closed', 'rejected')
    and new.decided_by is null then
    new.decided_by := auth.uid();
    new.decided_at := now();
  end if;

  if new.status = 'rejected'
    and (new.decision_note is null or length(trim(new.decision_note)) = 0) then
    raise exception 'Rejecting a purchase request requires a decision note';
  end if;

  return new;
end;
$$;

create function public.guard_purchase_request_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_manage_purchasing() then
    if tg_op = 'INSERT' then
      if new.status not in ('draft', 'submitted') then
        raise exception 'Staff can only create draft or submitted purchase requests';
      end if;
    else
      if new.decided_by is distinct from old.decided_by
        or new.decided_at is distinct from old.decided_at
        or new.decision_note is distinct from old.decision_note then
        raise exception 'Only managers can change purchase request decisions';
      end if;

      if new.status is distinct from old.status
        and not (old.status = 'draft' and new.status = 'submitted') then
        raise exception 'Staff can only submit their own draft purchase requests';
      end if;
    end if;
  end if;

  return new;
end;
$$;

create function public.ensure_supplier_bill_decision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('approved', 'partially_paid', 'paid')
    and new.approved_by is null then
    new.approved_by := auth.uid();
    new.approved_at := now();
  end if;

  if tg_op = 'UPDATE'
    and new.status <> 'draft'
    and (
      old.bill_reference is distinct from new.bill_reference
      or old.supplier_id is distinct from new.supplier_id
    ) then
    raise exception 'Approved supplier bills cannot change supplier or reference';
  end if;

  return new;
end;
$$;

create function public.guard_purchasing_authorship()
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
    raise exception 'Purchasing record creator is immutable';
  end if;

  return new;
end;
$$;

create function public.audit_purchase_request_status_change()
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
    'purchasing.request.status_changed',
    'purchase_request',
    new.id,
    jsonb_build_object('status', old.status),
    jsonb_build_object('status', new.status)
  );

  return new;
end;
$$;

create function public.audit_supplier_bill_status_change()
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
    'purchasing.bill.status_changed',
    'supplier_bill',
    new.id,
    jsonb_build_object('status', old.status),
    jsonb_build_object('status', new.status)
  );

  return new;
end;
$$;

create trigger suppliers_authorship_guard
before insert or update on public.suppliers
for each row
execute function public.guard_purchasing_authorship();

create trigger suppliers_set_updated_at
before update on public.suppliers
for each row
execute function public.set_updated_at();

create function public.stamp_supplier_payment_details()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;
  return new;
end;
$$;

create trigger supplier_payment_details_stamp
before insert or update on public.supplier_payment_details
for each row
execute function public.stamp_supplier_payment_details();

create trigger supplier_payment_details_set_updated_at
before update on public.supplier_payment_details
for each row
execute function public.set_updated_at();

create trigger purchase_requests_authorship_guard
before insert or update on public.purchase_requests
for each row
execute function public.guard_purchasing_authorship();

create trigger purchase_requests_decision_guard
before insert or update on public.purchase_requests
for each row
execute function public.ensure_purchase_request_decision();

create trigger purchase_requests_field_guard
before insert or update on public.purchase_requests
for each row
execute function public.guard_purchase_request_fields();

create trigger purchase_requests_audit_status
before update on public.purchase_requests
for each row
execute function public.audit_purchase_request_status_change();

create trigger purchase_requests_set_updated_at
before update on public.purchase_requests
for each row
execute function public.set_updated_at();

create trigger supplier_bills_authorship_guard
before insert or update on public.supplier_bills
for each row
execute function public.guard_purchasing_authorship();

create trigger supplier_bills_decision_guard
before insert or update on public.supplier_bills
for each row
execute function public.ensure_supplier_bill_decision();

create trigger supplier_bills_audit_status
before update on public.supplier_bills
for each row
execute function public.audit_supplier_bill_status_change();

create trigger supplier_bills_set_updated_at
before update on public.supplier_bills
for each row
execute function public.set_updated_at();

create trigger supplier_payments_authorship_guard
before insert or update on public.supplier_payments
for each row
execute function public.guard_purchasing_authorship();

create trigger supplier_payments_set_updated_at
before update on public.supplier_payments
for each row
execute function public.set_updated_at();

alter table public.purchasing_sequences enable row level security;
alter table public.suppliers enable row level security;
alter table public.supplier_payment_details enable row level security;
alter table public.purchase_requests enable row level security;
alter table public.supplier_bills enable row level security;
alter table public.supplier_payments enable row level security;

revoke all on table
  public.purchasing_sequences,
  public.suppliers,
  public.supplier_payment_details,
  public.purchase_requests,
  public.supplier_bills,
  public.supplier_payments
  from public, anon, authenticated, service_role;

grant select, insert, update on table public.suppliers to authenticated;
grant select, insert, update on table public.purchase_requests to authenticated;
grant select, insert, update on table public.supplier_bills to authenticated;
grant select, insert, update on table public.supplier_payments to authenticated;
grant select, insert, update on table public.supplier_payment_details to authenticated;

grant all on table
  public.purchasing_sequences,
  public.suppliers,
  public.supplier_payment_details,
  public.purchase_requests,
  public.supplier_bills,
  public.supplier_payments
  to service_role;

create policy suppliers_select_staff
  on public.suppliers for select to authenticated
  using (
    (select public.is_staff())
    or (select public.has_finance_access('view'))
  );

create policy suppliers_insert_manager
  on public.suppliers for insert to authenticated
  with check ((select public.can_manage_purchasing()));

create policy suppliers_update_manager
  on public.suppliers for update to authenticated
  using ((select public.can_manage_purchasing()))
  with check ((select public.can_manage_purchasing()));

create policy supplier_payment_details_select_finance
  on public.supplier_payment_details for select to authenticated
  using ((select public.has_finance_access('view')));

create policy supplier_payment_details_insert_finance
  on public.supplier_payment_details for insert to authenticated
  with check ((select public.has_finance_access('full')));

create policy supplier_payment_details_update_finance
  on public.supplier_payment_details for update to authenticated
  using ((select public.has_finance_access('full')))
  with check ((select public.has_finance_access('full')));

create policy purchase_requests_select_staff
  on public.purchase_requests for select to authenticated
  using (
    (select public.is_staff())
    or (select public.has_finance_access('view'))
  );

create policy purchase_requests_insert_staff
  on public.purchase_requests for insert to authenticated
  with check (
    (select public.is_staff())
    and requester_id = (select auth.uid())
  );

create policy purchase_requests_update_own_draft_or_manager
  on public.purchase_requests for update to authenticated
  using (
    (select public.can_manage_purchasing())
    or (
      requester_id = (select auth.uid())
      and status = 'draft'
    )
  )
  with check (
    (select public.can_manage_purchasing())
    or (
      requester_id = (select auth.uid())
      and status in ('draft', 'submitted')
    )
  );

create policy supplier_bills_select_staff
  on public.supplier_bills for select to authenticated
  using (
    (select public.is_staff())
    or (select public.has_finance_access('view'))
  );

create policy supplier_bills_insert_manager
  on public.supplier_bills for insert to authenticated
  with check ((select public.can_manage_purchasing()));

create policy supplier_bills_update_manager
  on public.supplier_bills for update to authenticated
  using ((select public.can_manage_purchasing()))
  with check ((select public.can_manage_purchasing()));

create policy supplier_payments_select_staff
  on public.supplier_payments for select to authenticated
  using (
    (select public.is_staff())
    or (select public.has_finance_access('view'))
  );

create policy supplier_payments_insert_manager
  on public.supplier_payments for insert to authenticated
  with check ((select public.can_manage_purchasing()));

create policy supplier_payments_update_manager
  on public.supplier_payments for update to authenticated
  using ((select public.can_manage_purchasing()))
  with check ((select public.can_manage_purchasing()));

revoke all on function public.can_manage_purchasing()
  from public, anon, authenticated, service_role;
grant execute on function public.can_manage_purchasing() to authenticated;

revoke all on function public.next_purchase_request_number()
  from public, anon, authenticated, service_role;
grant execute on function public.next_purchase_request_number() to authenticated;

revoke all on function public.ensure_purchase_request_decision()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_purchase_request_fields()
  from public, anon, authenticated, service_role;
revoke all on function public.ensure_supplier_bill_decision()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_purchasing_authorship()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_purchase_request_status_change()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_supplier_bill_status_change()
  from public, anon, authenticated, service_role;
revoke all on function public.stamp_supplier_payment_details()
  from public, anon, authenticated, service_role;

commit;
