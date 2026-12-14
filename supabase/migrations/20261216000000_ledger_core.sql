begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.audit_logs') is null
    or to_regprocedure('public.current_user_role()') is null
    or to_regprocedure('public.is_admin()') is null
    or to_regprocedure('public.is_staff()') is null
    or to_regprocedure('public.has_finance_access(text)') is null then
    raise exception
      'Preflight failed: apply the foundation, finance access and bank migrations first.';
  end if;

  if to_regclass('public.ledger_accounts') is not null
    or to_regclass('public.journal_entries') is not null
    or to_regclass('public.journal_lines') is not null then
    raise exception
      'Preflight failed: ledger objects already exist; inspect migration state.';
  end if;
end;
$preflight$;

create table public.ledger_accounts (
  id uuid primary key default gen_random_uuid(),
  code text not null
    check (code ~ '^[0-9A-Z][0-9A-Z.\-]{0,19}$'),
  name text not null
    check (length(trim(name)) between 1 and 160),
  account_type text not null
    check (account_type in ('asset', 'liability', 'equity', 'revenue', 'expense')),
  is_active boolean not null default true,
  notes text
    check (notes is null or length(notes) <= 2000),
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  updated_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index ledger_accounts_code_uidx
  on public.ledger_accounts (lower(code));
create index ledger_accounts_type_idx
  on public.ledger_accounts (account_type, is_active);

create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  entry_number text not null unique,
  entry_date date not null,
  description text not null
    check (length(trim(description)) between 1 and 300),
  reference text
    check (reference is null or length(trim(reference)) <= 120),
  status text not null default 'draft'
    check (status in ('draft', 'posted', 'void')),
  posted_by uuid
    references public.profiles (id) on delete set null,
  posted_at timestamptz,
  currency text not null default 'USD'
    check (currency ~ '^[A-Z]{3}$'),
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  updated_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    status in ('draft', 'void')
    or (posted_by is not null and posted_at is not null)
  )
);

create index journal_entries_status_date_idx
  on public.journal_entries (status, entry_date desc);
create index journal_entries_date_idx
  on public.journal_entries (entry_date desc);

create table public.journal_lines (
  id uuid primary key default gen_random_uuid(),
  journal_entry_id uuid not null
    references public.journal_entries (id) on delete cascade,
  ledger_account_id uuid not null
    references public.ledger_accounts (id) on delete restrict,
  debit numeric(14, 2) not null default 0
    check (debit >= 0),
  credit numeric(14, 2) not null default 0
    check (credit >= 0),
  memo text
    check (memo is null or length(memo) <= 500),
  created_at timestamptz not null default now(),
  check (
    (debit > 0 and credit = 0)
    or (credit > 0 and debit = 0)
  )
);

create index journal_lines_entry_idx
  on public.journal_lines (journal_entry_id);
create index journal_lines_account_idx
  on public.journal_lines (ledger_account_id);

create sequence public.journal_entry_number_seq;

create function public.next_journal_entry_number()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_value bigint;
begin
  next_value := nextval('public.journal_entry_number_seq');
  return 'JE-' || to_char(current_date, 'YYYY') || '-'
    || lpad(next_value::text, 5, '0');
end;
$$;

create function public.guard_ledger_authorship()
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
    raise exception 'Ledger record creator is immutable';
  end if;

  return new;
end;
$$;

create function public.guard_journal_entry_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.entry_number := public.next_journal_entry_number();
    return new;
  end if;

  if new.entry_number is distinct from old.entry_number
    or new.created_by is distinct from old.created_by then
    raise exception 'Journal entry origin is immutable';
  end if;

  if new.status is distinct from old.status then
    if new.status = 'posted' then
      if old.status <> 'draft' then
        raise exception 'Only draft journal entries can be posted';
      end if;
      if not exists (
        select 1 from public.journal_lines as line
        where line.journal_entry_id = new.id
      ) then
        raise exception 'A journal entry needs at least one line before posting';
      end if;
      if exists (
        select 1
        from public.journal_lines as line
        join public.ledger_accounts as account
          on account.id = line.ledger_account_id
        where line.journal_entry_id = new.id
          and not account.is_active
      ) then
        raise exception 'Journal entries cannot use inactive accounts';
      end if;
      if (
        select coalesce(sum(line.debit), 0) - coalesce(sum(line.credit), 0)
        from public.journal_lines as line
        where line.journal_entry_id = new.id
      ) <> 0 then
        raise exception 'Journal entry is not balanced; debits must equal credits';
      end if;
      new.posted_by := auth.uid();
      new.posted_at := now();
    elsif new.status = 'void' then
      if old.status <> 'posted' then
        raise exception 'Only posted journal entries can be voided';
      end if;
      new.posted_by := old.posted_by;
      new.posted_at := old.posted_at;
    elsif new.status = 'draft' then
      raise exception 'Journal entries cannot return to draft';
    end if;
  else
    if old.status = 'posted' then
      raise exception 'Posted journal entries cannot be edited; void and re-enter instead';
    end if;
    if old.status = 'void' then
      raise exception 'Voided journal entries cannot be edited';
    end if;
  end if;

  return new;
end;
$$;

create function public.guard_journal_entry_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status <> 'draft' then
    raise exception 'Only draft journal entries can be deleted';
  end if;
  return old;
end;
$$;

create function public.guard_journal_line_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_entry_id uuid;
  entry_status text;
begin
  if tg_op = 'INSERT' then
    target_entry_id := new.journal_entry_id;
  else
    target_entry_id := old.journal_entry_id;
  end if;

  select entry.status into entry_status
  from public.journal_entries as entry
  where entry.id = target_entry_id;

  if entry_status is null then
    raise exception 'Journal entry not found';
  end if;
  if entry_status <> 'draft' then
    raise exception 'Lines can only change while the journal entry is a draft';
  end if;

  if tg_op = 'UPDATE'
    and new.journal_entry_id is distinct from old.journal_entry_id then
    select entry.status into entry_status
    from public.journal_entries as entry
    where entry.id = new.journal_entry_id;
    if entry_status is null or entry_status <> 'draft' then
      raise exception 'Lines can only move between draft journal entries';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create function public.audit_ledger_change()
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
      'finance.ledger.' || tg_table_name || '.created',
      tg_table_name,
      new.id,
      null,
      to_jsonb(new)
    );
    return new;
  end if;

  if tg_op = 'UPDATE' then
    insert into public.audit_logs (
      actor_id, action, entity_type, entity_id, old_data, new_data
    )
    values (
      auth.uid(),
      'finance.ledger.' || tg_table_name || '.updated',
      tg_table_name,
      new.id,
      to_jsonb(old),
      to_jsonb(new)
    );
    return new;
  end if;

  if tg_op = 'DELETE' then
    insert into public.audit_logs (
      actor_id, action, entity_type, entity_id, old_data, new_data
    )
    values (
      auth.uid(),
      'finance.ledger.' || tg_table_name || '.deleted',
      tg_table_name,
      old.id,
      to_jsonb(old),
      null
    );
  end if;

  return old;
end;
$$;

create trigger ledger_accounts_authorship
before insert or update on public.ledger_accounts
for each row execute function public.guard_ledger_authorship();

create trigger journal_entries_authorship
before insert or update on public.journal_entries
for each row execute function public.guard_ledger_authorship();

create trigger journal_entries_change_guard
before insert or update on public.journal_entries
for each row execute function public.guard_journal_entry_change();

create trigger journal_entries_delete_guard
before delete on public.journal_entries
for each row execute function public.guard_journal_entry_delete();

create trigger journal_lines_change_guard
before insert or update or delete on public.journal_lines
for each row execute function public.guard_journal_line_change();

create trigger ledger_accounts_set_updated_at
before update on public.ledger_accounts
for each row execute function public.set_updated_at();

create trigger journal_entries_set_updated_at
before update on public.journal_entries
for each row execute function public.set_updated_at();

create trigger ledger_accounts_audit
after insert or update on public.ledger_accounts
for each row execute function public.audit_ledger_change();

create trigger journal_entries_audit
after insert or update on public.journal_entries
for each row execute function public.audit_ledger_change();

create trigger journal_lines_audit
after insert or update or delete on public.journal_lines
for each row execute function public.audit_ledger_change();

alter table public.ledger_accounts enable row level security;
alter table public.journal_entries enable row level security;
alter table public.journal_lines enable row level security;

revoke all on table
  public.ledger_accounts,
  public.journal_entries,
  public.journal_lines
  from public, anon, authenticated, service_role;

grant select, insert, update on table public.ledger_accounts
  to authenticated;

grant select, insert, update, delete on table public.journal_entries
  to authenticated;

grant select, insert, update, delete on table public.journal_lines
  to authenticated;

grant all on table
  public.ledger_accounts,
  public.journal_entries,
  public.journal_lines
  to service_role;

create policy ledger_accounts_select_finance
  on public.ledger_accounts for select to authenticated
  using ((select public.has_finance_access('view')));

create policy ledger_accounts_insert_finance
  on public.ledger_accounts for insert to authenticated
  with check ((select public.has_finance_access('full')));

create policy ledger_accounts_update_finance
  on public.ledger_accounts for update to authenticated
  using ((select public.has_finance_access('full')))
  with check ((select public.has_finance_access('full')));

create policy journal_entries_select_finance
  on public.journal_entries for select to authenticated
  using ((select public.has_finance_access('view')));

create policy journal_entries_insert_finance
  on public.journal_entries for insert to authenticated
  with check ((select public.has_finance_access('full')));

create policy journal_entries_update_finance
  on public.journal_entries for update to authenticated
  using ((select public.has_finance_access('full')))
  with check ((select public.has_finance_access('full')));

create policy journal_entries_delete_finance
  on public.journal_entries for delete to authenticated
  using ((select public.has_finance_access('full')));

create policy journal_lines_select_finance
  on public.journal_lines for select to authenticated
  using ((select public.has_finance_access('view')));

create policy journal_lines_insert_finance
  on public.journal_lines for insert to authenticated
  with check ((select public.has_finance_access('full')));

create policy journal_lines_update_finance
  on public.journal_lines for update to authenticated
  using ((select public.has_finance_access('full')))
  with check ((select public.has_finance_access('full')));

create policy journal_lines_delete_finance
  on public.journal_lines for delete to authenticated
  using ((select public.has_finance_access('full')));

create function public.ledger_trial_balance(target_date date default current_date)
returns table (
  ledger_account_id uuid,
  account_code text,
  account_name text,
  account_type text,
  debit_total numeric,
  credit_total numeric,
  balance numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_finance_access('view') then
    raise exception 'Trial balance is only visible to finance users';
  end if;

  return query
  select
    account.id,
    account.code,
    account.name,
    account.account_type,
    coalesce(movement.debit_total, 0) as debit_total,
    coalesce(movement.credit_total, 0) as credit_total,
    coalesce(movement.debit_total, 0) - coalesce(movement.credit_total, 0)
      as balance
  from public.ledger_accounts as account
  left join lateral (
    select
      sum(line.debit) as debit_total,
      sum(line.credit) as credit_total
    from public.journal_lines as line
    join public.journal_entries as entry
      on entry.id = line.journal_entry_id
    where line.ledger_account_id = account.id
      and entry.status = 'posted'
      and entry.entry_date <= target_date
  ) as movement on true
  where account.is_active
  order by account.code;
end;
$$;

revoke all on function public.next_journal_entry_number()
  from public, anon, authenticated, service_role;
grant execute on function public.next_journal_entry_number() to service_role;

revoke all on function public.guard_ledger_authorship()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_journal_entry_change()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_journal_entry_delete()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_journal_line_change()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_ledger_change()
  from public, anon, authenticated, service_role;
revoke all on function public.ledger_trial_balance(date)
  from public, anon, authenticated, service_role;
grant execute on function public.ledger_trial_balance(date) to authenticated;

-- Starter chart of accounts for a small service business.
insert into public.ledger_accounts (
  code, name, account_type, created_by, updated_by
)
select
  seed.code, seed.name, seed.account_type,
  profile.id, profile.id
from public.profiles as profile
cross join (values
  ('1000', 'Cash and bank', 'asset'),
  ('1010', 'Accounts receivable', 'asset'),
  ('1100', 'Other current assets', 'asset'),
  ('1500', 'Fixed assets', 'asset'),
  ('1510', 'Accumulated depreciation', 'asset'),
  ('2000', 'Accounts payable', 'liability'),
  ('2100', 'Other current liabilities', 'liability'),
  ('2500', 'Long-term liabilities', 'liability'),
  ('3000', 'Owner equity', 'equity'),
  ('3100', 'Retained earnings', 'equity'),
  ('4000', 'Service revenue', 'revenue'),
  ('4100', 'Other revenue', 'revenue'),
  ('5000', 'Cost of services', 'expense'),
  ('6000', 'Operating expenses', 'expense'),
  ('6100', 'Payroll expenses', 'expense'),
  ('6200', 'Office expenses', 'expense'),
  ('6300', 'Professional fees', 'expense'),
  ('6900', 'Other expenses', 'expense')
) as seed (code, name, account_type)
where profile.role in ('super_admin', 'admin')
  and profile.status = 'active'
limit 1;

commit;
