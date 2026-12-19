begin;

do $preflight$
begin
  if to_regclass('public.finance_budgets') is null
    or to_regclass('public.audit_logs') is null
    or to_regprocedure('public.has_finance_access(text)') is null then
    raise exception
      'Preflight failed: apply the finance budgets and finance access migrations first.';
  end if;
end;
$preflight$;

create or replace function public.guard_finance_budget_decision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and new.status <> 'draft' then
    raise exception 'New budgets must start as drafts';
  end if;

  if tg_op = 'UPDATE' then
    if old.expense_category_id is distinct from new.expense_category_id
      or old.budget_year is distinct from new.budget_year
      or old.budget_month is distinct from new.budget_month
      or old.currency is distinct from new.currency then
      raise exception 'Budget period, category, and currency cannot be changed after creation';
    end if;

    if new.status is distinct from old.status
      and not (
        (old.status = 'draft' and new.status = 'approved')
        or (old.status = 'approved' and new.status = 'closed')
        or (old.status = 'closed' and new.status = 'approved')
      ) then
      raise exception 'Invalid budget status transition';
    end if;

    if (
      new.approved_by is distinct from old.approved_by
      or new.approved_at is distinct from old.approved_at
    ) and not (old.status = 'closed' and new.status = 'approved') then
      raise exception 'Budget approval details can only change when a closed budget is reopened';
    end if;
  end if;

  if new.status = 'approved' then
    if tg_op = 'INSERT' then
      if new.approved_by is null then
        new.approved_by := auth.uid();
      end if;
      if new.approved_at is null then
        new.approved_at := now();
      end if;
    elsif new.status is distinct from old.status then
      new.approved_by := auth.uid();
      new.approved_at := now();
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.audit_finance_budget_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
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
  end if;

  if new.name is distinct from old.name
    or new.amount is distinct from old.amount
    or new.notes is distinct from old.notes then
    insert into public.audit_logs (
      actor_id, action, entity_type, entity_id, old_data, new_data
    )
    values (
      auth.uid(),
      'finance.budget.details_updated',
      'finance_budget',
      new.id,
      jsonb_build_object(
        'name', old.name,
        'amount', old.amount,
        'notes_changed', new.notes is distinct from old.notes
      ),
      jsonb_build_object(
        'name', new.name,
        'amount', new.amount,
        'notes_changed', new.notes is distinct from old.notes
      )
    );
  end if;

  return new;
end;
$$;

revoke all on function public.guard_finance_budget_decision()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_finance_budget_status_change()
  from public, anon, authenticated, service_role;

commit;
