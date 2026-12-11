begin;

create or replace function public.audit_finance_record_change()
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

create or replace function public.audit_expense_category_change()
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

drop function if exists public.log_finance_export(text, date, date);

create or replace function public.log_finance_export(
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

create or replace function public.log_finance_receipt_download(receipt_id uuid)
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
    jsonb_build_object(
      'result',
      case when download_allowed then 'allowed' else 'denied' end
    )
  );

  return download_allowed;
end;
$$;

revoke all on function public.audit_finance_record_change()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_expense_category_change()
  from public, anon, authenticated, service_role;

revoke all on function public.log_finance_export(text, date, date, boolean)
  from public, anon, service_role;
grant execute on function public.log_finance_export(text, date, date, boolean)
  to authenticated;

revoke all on function public.log_finance_receipt_download(uuid)
  from public, anon, service_role;
grant execute on function public.log_finance_receipt_download(uuid)
  to authenticated;

commit;
