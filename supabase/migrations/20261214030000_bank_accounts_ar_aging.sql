begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.clients') is null
    or to_regclass('public.invoices') is null
    or to_regclass('public.payments_received') is null
    or to_regclass('public.audit_logs') is null
    or to_regprocedure('public.has_finance_access(text)') is null
    or to_regprocedure('public.set_updated_at()') is null then
    raise exception
      'Preflight failed: apply the foundation, Phase 3B finance, and Phase 7 invoice migrations first.';
  end if;

  if to_regclass('public.bank_accounts') is not null
    or to_regclass('public.bank_transactions') is not null
    or to_regprocedure('public.finance_ar_aging(date)') is not null then
    raise exception
      'Preflight failed: bank account objects already exist; inspect migration state.';
  end if;
end;
$preflight$;

create table public.bank_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null
    check (length(trim(name)) between 1 and 120),
  bank_name text
    check (bank_name is null or length(trim(bank_name)) <= 160),
  account_number text
    check (account_number is null or length(trim(account_number)) <= 60),
  account_type text not null default 'checking'
    check (account_type in (
      'checking', 'savings', 'credit_card', 'cash', 'other'
    )),
  currency text not null default 'USD'
    check (currency ~ '^[A-Z]{3}$'),
  opening_balance numeric(14, 2) not null default 0,
  opening_balance_date date,
  current_balance numeric(14, 2) not null default 0,
  is_active boolean not null default true,
  notes text
    check (notes is null or length(notes) <= 4000),
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  updated_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    opening_balance_date is not null or opening_balance = 0
  )
);

create unique index bank_accounts_name_currency_uidx
  on public.bank_accounts (lower(name), currency);
create index bank_accounts_active_idx
  on public.bank_accounts (is_active, currency);

create table public.bank_transactions (
  id uuid primary key default gen_random_uuid(),
  bank_account_id uuid not null
    references public.bank_accounts (id) on delete restrict,
  transaction_date date not null,
  description text not null
    check (length(trim(description)) between 1 and 300),
  amount numeric(14, 2) not null check (amount <> 0),
  category text not null default 'other'
    check (category in (
      'client_payment', 'supplier_payment', 'transfer', 'bank_fee',
      'interest', 'payroll', 'tax', 'other'
    )),
  reference text
    check (reference is null or length(trim(reference)) <= 120),
  matched_invoice_id uuid
    references public.invoices (id) on delete set null,
  matched_payment_id uuid
    references public.payments_received (id) on delete set null,
  is_reconciled boolean not null default false,
  reconciled_at timestamptz,
  reconciled_by uuid
    references public.profiles (id) on delete set null,
  notes text
    check (notes is null or length(notes) <= 4000),
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  updated_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    not is_reconciled
    or (reconciled_at is not null and reconciled_by is not null)
  )
);

create index bank_transactions_account_date_idx
  on public.bank_transactions (bank_account_id, transaction_date desc);
create index bank_transactions_reconciled_idx
  on public.bank_transactions (bank_account_id, is_reconciled, transaction_date);
create index bank_transactions_invoice_idx
  on public.bank_transactions (matched_invoice_id)
  where matched_invoice_id is not null;

create function public.guard_bank_authorship()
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
    raise exception 'Bank record creator is immutable';
  end if;

  return new;
end;
$$;

create function public.guard_reconciled_bank_transaction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.is_reconciled and new.is_reconciled then
    if new.amount is distinct from old.amount
      or new.transaction_date is distinct from old.transaction_date
      or new.bank_account_id is distinct from old.bank_account_id
      or new.matched_invoice_id is distinct from old.matched_invoice_id
      or new.matched_payment_id is distinct from old.matched_payment_id
      or new.category is distinct from old.category then
      raise exception
        'Reconciled bank transactions cannot be modified; unreconcile first';
    end if;
  end if;

  if new.is_reconciled and not old.is_reconciled then
    if auth.uid() is null then
      raise exception 'A signed-in finance user is required to reconcile';
    end if;
    new.reconciled_at := now();
    new.reconciled_by := auth.uid();
  elsif not new.is_reconciled and old.is_reconciled then
    new.reconciled_at := null;
    new.reconciled_by := null;
  end if;

  return new;
end;
$$;

create function public.refresh_bank_account_balance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.bank_accounts as account
  set current_balance = account.opening_balance + coalesce(
    (
      select sum(transaction.amount)
      from public.bank_transactions as transaction
      where transaction.bank_account_id = account.id
    ),
    0
  )
  where account.id in (
    case when tg_op <> 'INSERT' then old.bank_account_id end,
    case when tg_op <> 'DELETE' then new.bank_account_id end
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create function public.audit_bank_transaction_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_logs (
      actor_id, action, entity_type, entity_id, old_data, new_data
    )
    values (
      auth.uid(),
      'finance.bank_transaction.created',
      'bank_transaction',
      new.id,
      null,
      jsonb_build_object(
        'bank_account_id', new.bank_account_id,
        'transaction_date', new.transaction_date,
        'amount', new.amount,
        'category', new.category
      )
    );
    return new;
  end if;

  if new.is_reconciled is distinct from old.is_reconciled then
    insert into public.audit_logs (
      actor_id, action, entity_type, entity_id, old_data, new_data
    )
    values (
      auth.uid(),
      case
        when new.is_reconciled then 'finance.bank_transaction.reconciled'
        else 'finance.bank_transaction.unreconciled'
      end,
      'bank_transaction',
      new.id,
      jsonb_build_object('is_reconciled', old.is_reconciled),
      jsonb_build_object('is_reconciled', new.is_reconciled)
    );
  end if;

  return new;
end;
$$;

create function public.audit_bank_account_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_logs (
    actor_id, action, entity_type, entity_id, old_data, new_data
  )
  values (
    auth.uid(),
    case tg_op when 'INSERT' then 'finance.bank_account.created' else 'finance.bank_account.updated' end,
    'bank_account',
    new.id,
    case when tg_op = 'UPDATE' then jsonb_build_object(
      'name', old.name,
      'is_active', old.is_active,
      'current_balance', old.current_balance
    ) else null end,
    jsonb_build_object(
      'name', new.name,
      'is_active', new.is_active,
      'current_balance', new.current_balance
    )
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger bank_accounts_authorship_guard
before insert or update on public.bank_accounts
for each row
execute function public.guard_bank_authorship();

create trigger bank_transactions_authorship_guard
before insert or update on public.bank_transactions
for each row
execute function public.guard_bank_authorship();

create trigger bank_transactions_reconciled_guard
before update on public.bank_transactions
for each row
execute function public.guard_reconciled_bank_transaction();

create trigger bank_transactions_refresh_balance
after insert or update or delete on public.bank_transactions
for each row
execute function public.refresh_bank_account_balance();

create trigger bank_transactions_set_updated_at
before update on public.bank_transactions
for each row
execute function public.set_updated_at();

create trigger bank_accounts_set_updated_at
before update on public.bank_accounts
for each row
execute function public.set_updated_at();

create trigger bank_transactions_audit_change
after insert or update on public.bank_transactions
for each row
execute function public.audit_bank_transaction_change();

create trigger bank_accounts_audit_change
after insert or update on public.bank_accounts
for each row
execute function public.audit_bank_account_change();

alter table public.bank_accounts enable row level security;
alter table public.bank_transactions enable row level security;

revoke all on table
  public.bank_accounts,
  public.bank_transactions
  from public, anon, authenticated, service_role;

grant select, insert, update on table public.bank_accounts to authenticated;
grant select, insert, update on table public.bank_transactions to authenticated;

grant all on table
  public.bank_accounts,
  public.bank_transactions
  to service_role;

create policy bank_accounts_select_finance
  on public.bank_accounts for select to authenticated
  using ((select public.has_finance_access('view')));

create policy bank_accounts_insert_finance
  on public.bank_accounts for insert to authenticated
  with check ((select public.has_finance_access('full')));

create policy bank_accounts_update_finance
  on public.bank_accounts for update to authenticated
  using ((select public.has_finance_access('full')))
  with check ((select public.has_finance_access('full')));

create policy bank_transactions_select_finance
  on public.bank_transactions for select to authenticated
  using ((select public.has_finance_access('view')));

create policy bank_transactions_insert_finance
  on public.bank_transactions for insert to authenticated
  with check ((select public.has_finance_access('full')));

create policy bank_transactions_update_finance
  on public.bank_transactions for update to authenticated
  using ((select public.has_finance_access('full')))
  with check ((select public.has_finance_access('full')));

create function public.finance_ar_aging(as_of_date date default current_date)
returns table (
  invoice_id uuid,
  invoice_number text,
  client_id uuid,
  client_name text,
  currency text,
  issue_date date,
  due_date date,
  total numeric,
  amount_paid numeric,
  balance_due numeric,
  days_overdue integer,
  bucket text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_finance_access('view') then
    raise exception 'Finance access is required to view receivables aging';
  end if;

  return query
  select
    invoice.id,
    invoice.invoice_number,
    invoice.client_id,
    client.company_name,
    invoice.currency,
    invoice.issue_date,
    invoice.due_date,
    invoice.total,
    invoice.amount_paid,
    invoice.balance_due,
    greatest(as_of_date - invoice.due_date, 0)::integer as days_overdue,
    case
      when invoice.due_date >= as_of_date then 'current'
      when as_of_date - invoice.due_date <= 30 then '1-30'
      when as_of_date - invoice.due_date <= 60 then '31-60'
      when as_of_date - invoice.due_date <= 90 then '61-90'
      else '90+'
    end as bucket
  from public.invoices as invoice
  join public.clients as client
    on client.id = invoice.client_id
  where invoice.status in ('sent', 'partial')
    and invoice.balance_due > 0;
end;
$$;

revoke all on function public.guard_bank_authorship()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_reconciled_bank_transaction()
  from public, anon, authenticated, service_role;
revoke all on function public.refresh_bank_account_balance()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_bank_transaction_change()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_bank_account_change()
  from public, anon, authenticated, service_role;
revoke all on function public.finance_ar_aging(date)
  from public, anon, authenticated, service_role;
grant execute on function public.finance_ar_aging(date) to authenticated;

commit;
