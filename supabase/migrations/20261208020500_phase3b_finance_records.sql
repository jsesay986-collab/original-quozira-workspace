begin;

do $preflight$
begin
  if to_regprocedure('public.has_finance_access(text)') is null
    or to_regclass('public.finance_access') is null
    or to_regclass('public.clients') is null
    or to_regclass('storage.buckets') is null
    or to_regclass('storage.objects') is null then
    raise exception
      'Phase 3B records migration stopped: the finance-permission foundation, Phase 3 clients, or Supabase Storage schema is missing.';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_class as relation
    where relation.oid = 'storage.objects'::regclass
      and not relation.relrowsecurity
  ) then
    raise exception
      'Phase 3B records migration stopped: RLS is not enabled on storage.objects.';
  end if;

  if to_regclass('public.payments_received') is not null
    or to_regclass('public.expenses') is not null
    or to_regclass('public.expense_categories') is not null
    or to_regclass('public.finance_receipts') is not null
    or exists (
      select 1
      from storage.buckets
      where id = 'quozira-finance-receipts'
    ) then
    raise exception
      'Phase 3B records migration stopped: one or more finance objects already exist; inspect before proceeding.';
  end if;
end;
$preflight$;

create table public.payments_received (
  id uuid primary key default gen_random_uuid(),
  received_on date not null,
  client_id uuid not null
    references public.clients (id) on delete restrict,
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'USD'
    check (currency ~ '^[A-Z]{3}$'),
  method text not null
    check (method in (
      'bank_transfer',
      'card',
      'mobile_money',
      'cash',
      'other'
    )),
  reference text
    check (reference is null or length(reference) <= 300),
  note text
    check (note is null or length(note) <= 5000),
  invoice_reference text
    check (invoice_reference is null or length(invoice_reference) <= 200),
  status text not null default 'active'
    check (status in ('active', 'void')),
  void_reason text
    check (void_reason is null or length(void_reason) <= 2000),
  voided_by uuid references public.profiles (id) on delete restrict,
  voided_at timestamptz,
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_by uuid not null
    references public.profiles (id) on delete restrict,
  updated_at timestamptz not null default now(),
  check (
    (status = 'active'
      and void_reason is null
      and voided_by is null
      and voided_at is null)
    or
    (status = 'void'
      and void_reason is not null
      and length(trim(void_reason)) > 0
      and voided_by is not null
      and voided_at is not null)
  )
);

create index payments_received_client_date_idx
  on public.payments_received (client_id, received_on desc);
create index payments_received_date_idx
  on public.payments_received (received_on desc);
create index payments_received_status_date_idx
  on public.payments_received (status, received_on);

create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null
    check (length(trim(name)) between 1 and 120),
  is_active boolean not null default true,
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_by uuid not null
    references public.profiles (id) on delete restrict,
  updated_at timestamptz not null default now()
);

create unique index expense_categories_name_lower_uidx
  on public.expense_categories (lower(name));

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null,
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'USD'
    check (currency ~ '^[A-Z]{3}$'),
  category_id uuid not null
    references public.expense_categories (id) on delete restrict,
  payee text not null
    check (length(trim(payee)) between 1 and 200),
  paid_by text not null
    check (length(trim(paid_by)) between 1 and 200),
  note text
    check (note is null or length(note) <= 5000),
  client_id uuid
    references public.clients (id) on delete restrict,
  status text not null default 'active'
    check (status in ('active', 'void')),
  void_reason text
    check (void_reason is null or length(void_reason) <= 2000),
  voided_by uuid references public.profiles (id) on delete restrict,
  voided_at timestamptz,
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_by uuid not null
    references public.profiles (id) on delete restrict,
  updated_at timestamptz not null default now(),
  check (
    (status = 'active'
      and void_reason is null
      and voided_by is null
      and voided_at is null)
    or
    (status = 'void'
      and void_reason is not null
      and length(trim(void_reason)) > 0
      and voided_by is not null
      and voided_at is not null)
  )
);

create index expenses_category_date_idx
  on public.expenses (category_id, expense_date desc);
create index expenses_client_date_idx
  on public.expenses (client_id, expense_date desc)
  where client_id is not null;
create index expenses_date_idx
  on public.expenses (expense_date desc);
create index expenses_status_date_idx
  on public.expenses (status, expense_date);

create table public.finance_receipts (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null
    references public.expenses (id) on delete restrict,
  storage_path text not null unique
    check (storage_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  content_type text not null
    check (content_type in ('application/pdf', 'image/jpeg', 'image/png')),
  size_bytes integer not null
    check (size_bytes between 1 and 5242880),
  original_filename text not null
    check (length(trim(original_filename)) between 1 and 255),
  upload_status text not null default 'pending'
    check (upload_status in ('pending', 'ready', 'failed')),
  is_current boolean not null default false,
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  uploaded_by uuid references public.profiles (id) on delete restrict,
  uploaded_at timestamptz,
  updated_by uuid not null
    references public.profiles (id) on delete restrict,
  updated_at timestamptz not null default now(),
  replaced_by_receipt_id uuid
    references public.finance_receipts (id) on delete restrict,
  replaced_by uuid references public.profiles (id) on delete restrict,
  replaced_at timestamptz,
  check (
    (upload_status = 'ready'
      and uploaded_by is not null
      and uploaded_at is not null)
    or
    (upload_status in ('pending', 'failed')
      and uploaded_by is null
      and uploaded_at is null)
  ),
  check (not is_current or upload_status = 'ready'),
  check (
    (replaced_at is null
      and replaced_by is null
      and replaced_by_receipt_id is null)
    or
    (replaced_at is not null
      and replaced_by is not null
      and replaced_by_receipt_id is not null)
  )
);

create unique index finance_receipts_one_current_per_expense_uidx
  on public.finance_receipts (expense_id)
  where is_current;
create index finance_receipts_expense_created_idx
  on public.finance_receipts (expense_id, created_at desc);

alter table public.payments_received enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_categories enable row level security;
alter table public.finance_receipts enable row level security;

revoke all on table public.payments_received
  from public, anon, authenticated, service_role;
revoke all on table public.expenses
  from public, anon, authenticated, service_role;
revoke all on table public.expense_categories
  from public, anon, authenticated, service_role;
revoke all on table public.finance_receipts
  from public, anon, authenticated, service_role;

grant select on table public.payments_received to authenticated;
grant insert (
  received_on, client_id, amount, currency, method, reference, note,
  invoice_reference
) on table public.payments_received to authenticated;
grant update (
  received_on, client_id, amount, currency, method, reference, note,
  invoice_reference, status, void_reason
) on table public.payments_received to authenticated;

grant select on table public.expense_categories to authenticated;
grant insert (name) on table public.expense_categories to authenticated;
grant update (name, is_active)
  on table public.expense_categories to authenticated;

grant select on table public.expenses to authenticated;
grant insert (
  expense_date, amount, currency, category_id, payee, paid_by, note, client_id
) on table public.expenses to authenticated;
grant update (
  expense_date, amount, currency, category_id, payee, paid_by, note,
  client_id, status, void_reason
) on table public.expenses to authenticated;

grant select on table public.finance_receipts to authenticated;
grant insert (
  expense_id, storage_path, content_type, size_bytes, original_filename
) on table public.finance_receipts to authenticated;
grant update (
  upload_status, is_current, replaced_by_receipt_id
) on table public.finance_receipts to authenticated;

create function public.guard_finance_record_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
begin
  if actor_id is null or not public.has_finance_access('full') then
    raise exception 'Full AAL2 finance access is required to change finance records';
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'active'
      or new.void_reason is not null
      or new.voided_by is not null
      or new.voided_at is not null then
      raise exception 'New finance records must start active';
    end if;

    new.created_by := actor_id;
    new.created_at := now();
    new.updated_by := actor_id;
    new.updated_at := now();
    return new;
  end if;

  if old.status = 'void' then
    raise exception 'Voided finance records cannot be edited';
  end if;

  if new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at then
    raise exception 'Finance record creation metadata is immutable';
  end if;

  new.updated_by := actor_id;
  new.updated_at := now();

  if new.status = 'void' then
    if new.void_reason is null or length(trim(new.void_reason)) = 0 then
      raise exception 'Voiding a finance record requires a reason';
    end if;

    new.voided_by := actor_id;
    new.voided_at := now();
  else
    if new.void_reason is not null then
      raise exception 'An active finance record cannot have a void reason';
    end if;

    new.voided_by := null;
    new.voided_at := null;
  end if;

  return new;
end;
$$;

create function public.audit_finance_record_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid;
  event_action text;
  event_entity text;
  old_values jsonb;
  new_values jsonb;
begin
  if tg_table_name = 'payments_received' then
    event_entity := 'finance_payment';
    if tg_op = 'INSERT' then
      event_action := 'finance.payment.created';
      new_values := jsonb_build_object(
        'amount', new.amount,
        'currency', new.currency,
        'received_on', new.received_on,
        'client_id', new.client_id,
        'method', new.method,
        'status', new.status
      );
    elsif old.status = 'active' and new.status = 'void' then
      event_action := 'finance.payment.voided';
      old_values := jsonb_build_object(
        'amount', old.amount,
        'currency', old.currency,
        'received_on', old.received_on,
        'client_id', old.client_id,
        'method', old.method,
        'status', old.status
      );
      new_values := jsonb_build_object(
        'amount', new.amount,
        'currency', new.currency,
        'received_on', new.received_on,
        'client_id', new.client_id,
        'method', new.method,
        'status', new.status
      );
    else
      event_action := 'finance.payment.updated';
      old_values := jsonb_build_object(
        'amount', old.amount,
        'currency', old.currency,
        'received_on', old.received_on,
        'client_id', old.client_id,
        'method', old.method,
        'status', old.status
      );
      new_values := jsonb_build_object(
        'amount', new.amount,
        'currency', new.currency,
        'received_on', new.received_on,
        'client_id', new.client_id,
        'method', new.method,
        'status', new.status
      );
    end if;
  else
    event_entity := 'finance_expense';
    if tg_op = 'INSERT' then
      event_action := 'finance.expense.created';
      new_values := jsonb_build_object(
        'amount', new.amount,
        'currency', new.currency,
        'expense_date', new.expense_date,
        'client_id', new.client_id,
        'category_id', new.category_id,
        'payee', new.payee,
        'status', new.status
      );
    elsif old.status = 'active' and new.status = 'void' then
      event_action := 'finance.expense.voided';
      old_values := jsonb_build_object(
        'amount', old.amount,
        'currency', old.currency,
        'expense_date', old.expense_date,
        'client_id', old.client_id,
        'category_id', old.category_id,
        'payee', old.payee,
        'status', old.status
      );
      new_values := jsonb_build_object(
        'amount', new.amount,
        'currency', new.currency,
        'expense_date', new.expense_date,
        'client_id', new.client_id,
        'category_id', new.category_id,
        'payee', new.payee,
        'status', new.status
      );
    else
      event_action := 'finance.expense.updated';
      old_values := jsonb_build_object(
        'amount', old.amount,
        'currency', old.currency,
        'expense_date', old.expense_date,
        'client_id', old.client_id,
        'category_id', old.category_id,
        'payee', old.payee,
        'status', old.status
      );
      new_values := jsonb_build_object(
        'amount', new.amount,
        'currency', new.currency,
        'expense_date', new.expense_date,
        'client_id', new.client_id,
        'category_id', new.category_id,
        'payee', new.payee,
        'status', new.status
      );
    end if;
  end if;

  if tg_op = 'INSERT' then
    actor_id := new.created_by;
  else
    actor_id := new.updated_by;
  end if;

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    old_data,
    new_data
  )
  values (
    actor_id,
    event_action,
    event_entity,
    new.id,
    old_values,
    new_values
  );

  return new;
end;
$$;

create function public.guard_expense_category_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  category_is_active boolean;
begin
  if actor_id is null or not public.has_finance_access('full') then
    raise exception 'Full AAL2 finance access is required to change expenses';
  end if;

  if tg_op = 'INSERT' then
    select category.is_active
    into category_is_active
    from public.expense_categories as category
    where category.id = new.category_id;

    if not found or not category_is_active then
      raise exception 'New or changed expenses require an active category';
    end if;
  elsif new.category_id is distinct from old.category_id then
    select category.is_active
    into category_is_active
    from public.expense_categories as category
    where category.id = new.category_id;

    if not found or not category_is_active then
      raise exception 'New or changed expenses require an active category';
    end if;
  end if;

  return new;
end;
$$;

create function public.guard_expense_category_record()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
begin
  if actor_id is null or not public.has_finance_access('full') then
    raise exception 'Full AAL2 finance access is required to change expense categories';
  end if;

  if tg_op = 'INSERT' then
    new.created_by := actor_id;
    new.created_at := now();
  else
    if new.created_by is distinct from old.created_by
      or new.created_at is distinct from old.created_at then
      raise exception 'Expense category creation metadata is immutable';
    end if;
  end if;

  new.updated_by := actor_id;
  new.updated_at := now();
  return new;
end;
$$;

create function public.audit_expense_category_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid;
  event_action text;
begin
  if tg_op = 'INSERT' then
    actor_id := new.created_by;
    event_action := 'finance.expense_category.created';
  else
    actor_id := new.updated_by;
    event_action := 'finance.expense_category.updated';
  end if;

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    old_data,
    new_data
  )
  values (
    actor_id,
    event_action,
    'finance_expense_category',
    new.id,
    case
      when tg_op = 'INSERT' then null
      else jsonb_build_object(
        'name', old.name,
        'is_active', old.is_active
      )
    end,
    jsonb_build_object(
      'name', new.name,
      'is_active', new.is_active
    )
  );

  return new;
end;
$$;

create function public.guard_finance_receipt_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
begin
  if actor_id is null or not public.has_finance_access('full') then
    raise exception 'Full AAL2 finance access is required to change receipts';
  end if;

  if tg_op = 'INSERT' then
    if new.upload_status <> 'pending'
      or new.is_current
      or new.uploaded_by is not null
      or new.uploaded_at is not null
      or new.updated_by is not null
      or new.replaced_by_receipt_id is not null
      or new.replaced_by is not null
      or new.replaced_at is not null then
      raise exception 'A new receipt must start as a pending opaque upload';
    end if;

    new.created_by := actor_id;
    new.created_at := now();
    new.updated_by := actor_id;
    new.updated_at := now();
    return new;
  end if;

  if new.id is distinct from old.id
    or new.expense_id is distinct from old.expense_id
    or new.storage_path is distinct from old.storage_path
    or new.content_type is distinct from old.content_type
    or new.size_bytes is distinct from old.size_bytes
    or new.original_filename is distinct from old.original_filename
    or new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at
    or new.updated_by is distinct from old.updated_by
    or new.updated_at is distinct from old.updated_at then
    raise exception 'Receipt identity and upload metadata are immutable';
  end if;

  new.updated_by := actor_id;
  new.updated_at := now();

  if old.upload_status = 'pending' then
    if new.upload_status = 'ready' then
      if not new.is_current
        or new.replaced_by_receipt_id is not null
        or not exists (
          select 1
          from storage.objects as object
          where object.bucket_id = 'quozira-finance-receipts'
            and object.name = old.storage_path
        ) then
        raise exception 'A receipt must exist in the private bucket before it is activated';
      end if;

      new.uploaded_by := actor_id;
      new.uploaded_at := now();
    elsif new.upload_status = 'failed' then
      if new.is_current then
        raise exception 'A failed receipt cannot be current';
      end if;
      new.uploaded_by := null;
      new.uploaded_at := null;
    elsif new.upload_status <> 'pending' then
      raise exception 'Invalid receipt upload-state transition';
    end if;
  elsif old.upload_status = 'ready' then
    if new.upload_status <> 'ready' then
      raise exception 'A completed receipt cannot change upload state';
    end if;

    if old.is_current and not new.is_current then
      if new.replaced_by_receipt_id is null
        or not exists (
          select 1
          from public.finance_receipts as replacement
          where replacement.id = new.replaced_by_receipt_id
            and replacement.expense_id = old.expense_id
            and replacement.upload_status = 'pending'
        ) then
        raise exception 'Replacing a receipt requires a pending version for the same expense';
      end if;
      new.replaced_by := actor_id;
      new.replaced_at := now();
    elsif not old.is_current and new.is_current then
      raise exception 'A replaced receipt cannot be made current again';
    else
      new.replaced_by_receipt_id := old.replaced_by_receipt_id;
      new.replaced_by := old.replaced_by;
      new.replaced_at := old.replaced_at;
    end if;
  else
    raise exception 'A failed receipt cannot be edited';
  end if;

  return new;
end;
$$;

create function public.audit_finance_receipt_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid;
  event_action text;
begin
  if tg_op = 'INSERT' then
    actor_id := new.created_by;
    event_action := 'finance.receipt.upload_started';
  elsif old.upload_status = 'pending' and new.upload_status = 'ready' then
    actor_id := new.updated_by;
    event_action := 'finance.receipt.uploaded';
  elsif old.upload_status = 'pending' and new.upload_status = 'failed' then
    actor_id := new.updated_by;
    event_action := 'finance.receipt.upload_failed';
  elsif old.is_current and not new.is_current then
    actor_id := new.updated_by;
    event_action := 'finance.receipt.replaced';
  else
    return new;
  end if;

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    old_data,
    new_data
  )
  values (
    actor_id,
    event_action,
    'finance_receipt',
    new.id,
    case
      when tg_op = 'INSERT' then null
      else jsonb_build_object(
        'upload_status', old.upload_status,
        'is_current', old.is_current
      )
    end,
    jsonb_build_object(
      'expense_id', new.expense_id,
      'content_type', new.content_type,
      'size_bytes', new.size_bytes,
      'upload_status', new.upload_status,
      'is_current', new.is_current,
      'replaced_by_receipt_id', new.replaced_by_receipt_id
    )
  );

  return new;
end;
$$;

create function public.prevent_finance_hard_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'Finance records and receipt history cannot be deleted';
end;
$$;

create function public.list_finance_clients()
returns table (client_id uuid, company_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select client.id, client.company_name
  from public.clients as client
  where (select public.has_finance_access('view'))
  order by client.company_name, client.id;
$$;

create function public.log_finance_export(
  export_kind text,
  export_from date,
  export_through date,
  include_voided boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  audit_event_id uuid;
begin
  if actor_id is null or not public.has_finance_access('full') then
    raise exception 'Full AAL2 finance access is required to export records';
  end if;

  if export_kind not in ('payments', 'expenses') then
    raise exception 'Unsupported finance export type';
  end if;

  if export_from is null
    or export_through is null
    or export_from > export_through
    or include_voided is null then
    raise exception 'A valid export date range and include-voided choice are required';
  end if;

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    old_data,
    new_data
  )
  values (
    actor_id,
    'finance.exported',
    'finance_export',
    null,
    jsonb_build_object(
      'record_type', export_kind,
      'from', export_from,
      'through', export_through,
      'include_voided', include_voided
    )
  )
  returning id into audit_event_id;

  return audit_event_id;
end;
$$;

create function public.log_finance_receipt_download(receipt_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  download_allowed boolean := false;
begin
  if actor_id is null or not public.is_login_staff() then
    raise exception 'A staff profile is required to request a receipt';
  end if;

  download_allowed :=
    public.has_finance_access('view')
    and exists (
      select 1
      from public.finance_receipts as receipt
      where receipt.id = $1
        and receipt.upload_status = 'ready'
    );

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    new_data
  )
  values (
    actor_id,
    case
      when download_allowed then 'finance.receipt.download_requested'
      else 'finance.receipt.download_denied'
    end,
    'finance_receipt',
    receipt_id,
    jsonb_build_object('result', case when download_allowed then 'allowed' else 'denied' end)
  );

  return download_allowed;
end;
$$;

create trigger payments_received_guard
before insert or update on public.payments_received
for each row
execute function public.guard_finance_record_change();

create trigger payments_received_audit
after insert or update on public.payments_received
for each row
execute function public.audit_finance_record_change();

create trigger payments_received_no_delete
before delete on public.payments_received
for each row
execute function public.prevent_finance_hard_delete();

create trigger expense_categories_guard
before insert or update on public.expense_categories
for each row
execute function public.guard_expense_category_record();

create trigger expense_categories_audit
after insert or update on public.expense_categories
for each row
execute function public.audit_expense_category_change();

create trigger expense_categories_no_delete
before delete on public.expense_categories
for each row
execute function public.prevent_finance_hard_delete();

create trigger expenses_guard
before insert or update on public.expenses
for each row
execute function public.guard_finance_record_change();

create trigger expenses_category_guard
before insert or update on public.expenses
for each row
execute function public.guard_expense_category_change();

create trigger expenses_audit
after insert or update on public.expenses
for each row
execute function public.audit_finance_record_change();

create trigger expenses_no_delete
before delete on public.expenses
for each row
execute function public.prevent_finance_hard_delete();

create trigger finance_receipts_guard
before insert or update on public.finance_receipts
for each row
execute function public.guard_finance_receipt_change();

create trigger finance_receipts_audit
after insert or update on public.finance_receipts
for each row
execute function public.audit_finance_receipt_change();

create trigger finance_receipts_no_delete
before delete on public.finance_receipts
for each row
execute function public.prevent_finance_hard_delete();

create policy payments_received_select_finance
  on public.payments_received
  for select
  to authenticated
  using ((select public.has_finance_access('view')));

create policy payments_received_insert_finance
  on public.payments_received
  for insert
  to authenticated
  with check ((select public.has_finance_access('full')));

create policy payments_received_update_finance
  on public.payments_received
  for update
  to authenticated
  using ((select public.has_finance_access('full')))
  with check ((select public.has_finance_access('full')));

create policy expense_categories_select_finance
  on public.expense_categories
  for select
  to authenticated
  using ((select public.has_finance_access('view')));

create policy expense_categories_insert_finance
  on public.expense_categories
  for insert
  to authenticated
  with check ((select public.has_finance_access('full')));

create policy expense_categories_update_finance
  on public.expense_categories
  for update
  to authenticated
  using ((select public.has_finance_access('full')))
  with check ((select public.has_finance_access('full')));

create policy expenses_select_finance
  on public.expenses
  for select
  to authenticated
  using ((select public.has_finance_access('view')));

create policy expenses_insert_finance
  on public.expenses
  for insert
  to authenticated
  with check ((select public.has_finance_access('full')));

create policy expenses_update_finance
  on public.expenses
  for update
  to authenticated
  using ((select public.has_finance_access('full')))
  with check ((select public.has_finance_access('full')));

create policy finance_receipts_select_finance
  on public.finance_receipts
  for select
  to authenticated
  using ((select public.has_finance_access('view')));

create policy finance_receipts_insert_finance
  on public.finance_receipts
  for insert
  to authenticated
  with check ((select public.has_finance_access('full')));

create policy finance_receipts_update_finance
  on public.finance_receipts
  for update
  to authenticated
  using ((select public.has_finance_access('full')))
  with check ((select public.has_finance_access('full')));

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'quozira-finance-receipts',
  'Quozira Finance Receipts',
  false,
  5242880,
  array['application/pdf', 'image/jpeg', 'image/png']::text[]
);

-- Authenticated and anonymous API sessions cannot access this bucket directly.
-- Server-only Storage API operations use the platform service_role, which
-- bypasses RLS; other buckets pass through unchanged.
create policy finance_receipts_no_browser_access
  on storage.objects
  as restrictive
  for all
  to anon, authenticated
  using (bucket_id <> 'quozira-finance-receipts')
  with check (bucket_id <> 'quozira-finance-receipts');

revoke all on function public.guard_finance_record_change()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_finance_record_change()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_expense_category_change()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_expense_category_record()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_expense_category_change()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_finance_receipt_change()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_finance_receipt_change()
  from public, anon, authenticated, service_role;
revoke all on function public.prevent_finance_hard_delete()
  from public, anon, authenticated, service_role;
revoke all on function public.list_finance_clients()
  from public, anon, service_role;
grant execute on function public.list_finance_clients()
  to authenticated;
revoke all on function public.log_finance_export(text, date, date, boolean)
  from public, anon, service_role;
grant execute on function public.log_finance_export(text, date, date, boolean)
  to authenticated;
revoke all on function public.log_finance_receipt_download(uuid)
  from public, anon, service_role;
grant execute on function public.log_finance_receipt_download(uuid)
  to authenticated;

commit;
