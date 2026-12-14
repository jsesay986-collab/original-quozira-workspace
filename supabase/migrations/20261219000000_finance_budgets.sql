begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.audit_logs') is null
    or to_regclass('public.expense_categories') is null
    or to_regclass('public.expenses') is null
    or to_regprocedure('public.current_user_role()') is null
    or to_regprocedure('public.is_staff()') is null
    or to_regprocedure('public.has_finance_access(text)') is null
    or to_regprocedure('public.set_updated_at()') is null then
    raise exception 'Preflight failed: apply the foundation and finance migrations first.';
  end if;

  if to_regclass('public.finance_budgets') is not null then
    raise exception 'Preflight failed: finance_budgets already exists; inspect migration state.';
  end if;
end;
$preflight$;

create table public.finance_budgets (
  id uuid primary key default gen_random_uuid(),
  name text not null
    check (length(trim(name)) between 1 and 200),
  budget_year integer not null
    check (budget_year between 2000 and 2100),
  budget_month integer
    check (budget_month is null or budget_month between 1 and 12),
  expense_category_id uuid
    references public.expense_categories (id) on delete restrict,
  amount numeric(14, 2) not null
    check (amount > 0),
  currency text not null default 'USD'
    check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'draft'
    check (status in ('draft', 'approved', 'closed')),
  notes text
    check (notes is null or length(notes) <= 4000),
  approved_by uuid
    references public.profiles (id) on delete set null,
  approved_at timestamptz,
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  updated_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    status <> 'approved'
    or (approved_by is not null and approved_at is not null)
  )
);

create index finance_budgets_period_idx
  on public.finance_budgets (budget_year, budget_month);
create index finance_budgets_category_idx
  on public.finance_budgets (expense_category_id);
create unique index finance_budgets_scope_uidx
  on public.finance_budgets (
    budget_year,
    coalesce(budget_month, 0),
    coalesce(expense_category_id, '00000000-0000-0000-0000-000000000000'::uuid),
    currency
  )
  where status <> 'closed';

create function public.guard_finance_budget_decision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.status <> 'draft' then
    if old.expense_category_id is distinct from new.expense_category_id
      or old.budget_year is distinct from new.budget_year
      or old.budget_month is distinct from new.budget_month
      or old.currency is distinct from new.currency
      or old.amount is distinct from new.amount then
      raise exception 'Approved budgets cannot change period, category, currency or amount';
    end if;
  end if;

  if new.status = 'approved' and new.approved_by is null then
    new.approved_by := auth.uid();
    new.approved_at := now();
  end if;

  return new;
end;
$$;

create function public.guard_finance_budget_authorship()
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
    raise exception 'Budget creator is immutable';
  end if;

  return new;
end;
$$;

create function public.audit_finance_budget_status_change()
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
    'finance.budget.status_changed',
    'finance_budget',
    new.id,
    jsonb_build_object('status', old.status),
    jsonb_build_object('status', new.status)
  );

  return new;
end;
$$;

create trigger finance_budgets_authorship_guard
before insert or update on public.finance_budgets
for each row
execute function public.guard_finance_budget_authorship();

create trigger finance_budgets_decision_guard
before insert or update on public.finance_budgets
for each row
execute function public.guard_finance_budget_decision();

create trigger finance_budgets_audit_status
before update on public.finance_budgets
for each row
execute function public.audit_finance_budget_status_change();

create trigger finance_budgets_set_updated_at
before update on public.finance_budgets
for each row
execute function public.set_updated_at();

alter table public.finance_budgets enable row level security;

revoke all on table public.finance_budgets
  from public, anon, authenticated, service_role;

grant select on table public.finance_budgets to authenticated;
grant insert, update on table public.finance_budgets to authenticated;

grant all on table public.finance_budgets to service_role;

create policy finance_budgets_select_staff
  on public.finance_budgets for select to authenticated
  using (
    (select public.is_staff())
    or (select public.has_finance_access('view'))
  );

create policy finance_budgets_insert_finance
  on public.finance_budgets for insert to authenticated
  with check ((select public.has_finance_access('full')));

create policy finance_budgets_update_finance
  on public.finance_budgets for update to authenticated
  using ((select public.has_finance_access('full')))
  with check ((select public.has_finance_access('full')));

revoke all on function public.guard_finance_budget_decision()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_finance_budget_authorship()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_finance_budget_status_change()
  from public, anon, authenticated, service_role;

commit;
