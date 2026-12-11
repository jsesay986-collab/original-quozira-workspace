begin;

do $preflight$
begin
  if to_regclass('public.payments_received') is null
    or to_regclass('public.expenses') is null
    or to_regclass('public.finance_receipts') is null
    or to_regclass('public.audit_logs') is null
    or to_regclass('public.profiles') is null
    or to_regprocedure('public.is_super_admin_aal2()') is null
    or to_regprocedure('public.has_finance_access(text)') is null
    or to_regprocedure('public.log_finance_export(text,date,date,boolean)') is null
    or to_regprocedure('public.log_finance_receipt_download(uuid)') is null
    or to_regprocedure('public.guard_finance_record_change()') is null
    or to_regprocedure('public.audit_finance_record_change()') is null then
    raise exception
      'Preflight failed: apply and verify the foundation and finance-record migrations first.';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_attribute as attribute
    where attribute.attrelid in (
      'public.payments_received'::regclass,
      'public.expenses'::regclass
    )
      and attribute.attname in (
        'deleted_at',
        'deleted_by',
        'deletion_reason',
        'deleted_status'
      )
      and not attribute.attisdropped
  ) then
    raise exception
      'Preflight failed: soft-delete columns already exist; inspect the prior migration state.';
  end if;

  if to_regprocedure('public.soft_delete_finance_payment(uuid,text)') is not null
    or to_regprocedure('public.restore_finance_payment(uuid)') is not null
    or to_regprocedure('public.soft_delete_finance_expense(uuid,text)') is not null
    or to_regprocedure('public.restore_finance_expense(uuid)') is not null
    or to_regprocedure('public.log_finance_export(text,date,date,boolean,boolean)') is not null then
    raise exception
      'Preflight failed: a soft-delete function already exists; inspect the prior migration state.';
  end if;
end;
$preflight$;

-- Existing rows remain normal active/void finance records. All new columns are
-- nullable, so the migration does not require backfill or fail on real data.
alter table public.payments_received
  add column deleted_at timestamptz,
  add column deleted_by uuid
    references public.profiles (id) on delete restrict,
  add column deletion_reason text,
  add column deleted_status text;

alter table public.payments_received
  add constraint payments_received_deletion_metadata_check
  check (
    (deleted_at is null)
      = (deleted_by is null)
    and (deleted_at is null)
      = (deletion_reason is null)
    and (deleted_at is null)
      = (deleted_status is null)
    and (
      deleted_status is null
      or deleted_status in ('active', 'void')
    )
    and (
      deletion_reason is null
      or length(trim(deletion_reason)) between 1 and 2000
    )
  );

alter table public.expenses
  add column deleted_at timestamptz,
  add column deleted_by uuid
    references public.profiles (id) on delete restrict,
  add column deletion_reason text,
  add column deleted_status text;

alter table public.expenses
  add constraint expenses_deletion_metadata_check
  check (
    (deleted_at is null)
      = (deleted_by is null)
    and (deleted_at is null)
      = (deletion_reason is null)
    and (deleted_at is null)
      = (deleted_status is null)
    and (
      deleted_status is null
      or deleted_status in ('active', 'void')
    )
    and (
      deletion_reason is null
      or length(trim(deletion_reason)) between 1 and 2000
    )
  );

create index payments_received_deleted_at_idx
  on public.payments_received (deleted_at)
  where deleted_at is not null;
create index expenses_deleted_at_idx
  on public.expenses (deleted_at)
  where deleted_at is not null;

revoke delete on table public.payments_received
  from public, anon, authenticated, service_role;
revoke delete on table public.expenses
  from public, anon, authenticated, service_role;
revoke delete on table public.finance_receipts
  from public, anon, authenticated, service_role;

create or replace function public.guard_finance_record_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  super_admin_access boolean := (select public.is_super_admin_aal2());
  deletion_fields text[] := array[
    'updated_by',
    'updated_at',
    'deleted_at',
    'deleted_by',
    'deletion_reason',
    'deleted_status'
  ];
begin
  if actor_id is null
    or not public.has_finance_access('full') then
    raise exception
      'Full AAL2 finance access is required to change finance records';
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'active'
      or new.void_reason is not null
      or new.voided_by is not null
      or new.voided_at is not null
      or new.deleted_at is not null
      or new.deleted_by is not null
      or new.deletion_reason is not null
      or new.deleted_status is not null then
      raise exception 'New finance records must start active';
    end if;

    new.created_by := actor_id;
    new.created_at := now();
    new.updated_by := actor_id;
    new.updated_at := now();
    return new;
  end if;

  if new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at then
    raise exception 'Finance record creation metadata is immutable';
  end if;

  -- Restore a soft-deleted record. Status is returned to deleted_status.
  if old.deleted_at is not null then
    if not super_admin_access
      or new.deleted_at is not null
      or new.deleted_by is not null
      or new.deletion_reason is not null
      or new.deleted_status is not null
      or new.status is distinct from old.deleted_status
      or (to_jsonb(new) - deletion_fields)
        is distinct from (to_jsonb(old) - deletion_fields) then
      raise exception
        'Deleted finance records can only be restored to their prior status by an AAL2 Super Administrator';
    end if;

    new.updated_by := actor_id;
    new.updated_at := now();
    return new;
  end if;

  -- Soft delete an unchanged active or void record.
  if new.deleted_at is not null then
    if not super_admin_access
      or new.deletion_reason is null
      or length(trim(new.deletion_reason)) = 0
      or (to_jsonb(new) - deletion_fields)
        is distinct from (to_jsonb(old) - deletion_fields) then
      raise exception
        'Only an AAL2 Super Administrator can soft-delete an unchanged record with a reason';
    end if;

    new.deleted_at := now();
    new.deleted_by := actor_id;
    new.deletion_reason := trim(new.deletion_reason);
    new.deleted_status := old.status;
    new.updated_by := actor_id;
    new.updated_at := now();
    return new;
  end if;

  -- Restore a voided record to active.
  if old.status = 'void' then
    if not super_admin_access
      or new.status <> 'active'
      or new.void_reason is not null
      or new.voided_by is not null
      or new.voided_at is not null
      or (to_jsonb(new) - array[
        'updated_by',
        'updated_at',
        'status',
        'void_reason',
        'voided_by',
        'voided_at'
      ]) is distinct from
         (to_jsonb(old) - array[
        'updated_by',
        'updated_at',
        'status',
        'void_reason',
        'voided_by',
        'voided_at'
      ]) then
      raise exception
        'Voided finance records can only be restored by an AAL2 Super Administrator';
    end if;

    new.updated_by := actor_id;
    new.updated_at := now();
    return new;
  end if;

  if old.status <> 'active' then
    raise exception 'Only active finance records can be edited';
  end if;

  new.updated_by := actor_id;
  new.updated_at := now();

  if new.status = 'void' then
    if new.void_reason is null
      or length(trim(new.void_reason)) = 0 then
      raise exception 'Voiding a finance record requires a reason';
    end if;
    new.void_reason := trim(new.void_reason);
    new.voided_by := actor_id;
    new.voided_at := now();
  elsif new.status = 'active' then
    if new.void_reason is not null then
      raise exception 'An active finance record cannot have a void reason';
    end if;
    new.voided_by := null;
    new.voided_at := null;
  else
    raise exception 'Unsupported finance record status';
  end if;

  return new;
end;
$$;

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
  omitted_fields text[];
begin
  if tg_table_name = 'payments_received' then
    event_entity := 'finance_payment';
    omitted_fields := array[
      'note',
      'reference',
      'invoice_reference'
    ];
  else
    event_entity := 'finance_expense';
    omitted_fields := array['note'];
  end if;

  if tg_op = 'INSERT' then
    event_action := 'finance.' ||
      case
        when tg_table_name = 'payments_received'
        then 'payment'
        else 'expense'
      end || '.created';
    old_values := null;
    new_values := to_jsonb(new) - omitted_fields;
    actor_id := new.created_by;
  else
    old_values := to_jsonb(old) - omitted_fields;
    new_values := to_jsonb(new) - omitted_fields;
    actor_id := new.updated_by;

    if old.deleted_at is null and new.deleted_at is not null then
      event_action := 'finance.' ||
        case
          when tg_table_name = 'payments_received'
          then 'payment'
          else 'expense'
        end || '.deleted';
    elsif old.deleted_at is not null and new.deleted_at is null then
      event_action := 'finance.' ||
        case
          when tg_table_name = 'payments_received'
          then 'payment'
          else 'expense'
        end || '.restored';
    elsif old.status = 'void' and new.status = 'active' then
      event_action := 'finance.' ||
        case
          when tg_table_name = 'payments_received'
          then 'payment'
          else 'expense'
        end || '.restored';
    elsif old.status = 'active' and new.status = 'void' then
      event_action := 'finance.' ||
        case
          when tg_table_name = 'payments_received'
          then 'payment'
          else 'expense'
        end || '.voided';
    else
      event_action := 'finance.' ||
        case
          when tg_table_name = 'payments_received'
          then 'payment'
          else 'expense'
        end || '.updated';
    end if;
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

create or replace function public.soft_delete_finance_payment(
  target_payment_id uuid,
  reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  affected_count integer;
begin
  if actor_id is null
    or not public.is_super_admin_aal2() then
    raise exception
      'Only an AAL2 Super Administrator can delete a finance record';
  end if;

  if reason is null
    or length(trim(reason)) not between 1 and 2000 then
    raise exception 'A deletion reason is required';
  end if;

  update public.payments_received
  set deleted_at = now(),
      deleted_by = actor_id,
      deletion_reason = trim(reason),
      deleted_status = status
  where id = target_payment_id
    and deleted_at is null;

  get diagnostics affected_count = row_count;
  if affected_count <> 1 then
    raise exception 'Payment not found or already deleted';
  end if;
end;
$$;

create or replace function public.restore_finance_payment(
  target_payment_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  affected_count integer;
begin
  if actor_id is null
    or not public.is_super_admin_aal2() then
    raise exception
      'Only an AAL2 Super Administrator can restore a finance record';
  end if;

  update public.payments_received
  set deleted_at = null,
      deleted_by = null,
      deletion_reason = null,
      deleted_status = null
  where id = target_payment_id
    and deleted_at is not null;

  get diagnostics affected_count = row_count;
  if affected_count = 1 then
    return;
  end if;

  update public.payments_received
  set status = 'active',
      void_reason = null,
      voided_by = null,
      voided_at = null
  where id = target_payment_id
    and deleted_at is null
    and status = 'void';

  get diagnostics affected_count = row_count;
  if affected_count <> 1 then
    raise exception 'Payment is neither deleted nor voided';
  end if;
end;
$$;

create or replace function public.soft_delete_finance_expense(
  target_expense_id uuid,
  reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  affected_count integer;
begin
  if actor_id is null
    or not public.is_super_admin_aal2() then
    raise exception
      'Only an AAL2 Super Administrator can delete a finance record';
  end if;

  if reason is null
    or length(trim(reason)) not between 1 and 2000 then
    raise exception 'A deletion reason is required';
  end if;

  update public.expenses
  set deleted_at = now(),
      deleted_by = actor_id,
      deletion_reason = trim(reason),
      deleted_status = status
  where id = target_expense_id
    and deleted_at is null;

  get diagnostics affected_count = row_count;
  if affected_count <> 1 then
    raise exception 'Expense not found or already deleted';
  end if;
end;
$$;

create or replace function public.restore_finance_expense(
  target_expense_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  affected_count integer;
begin
  if actor_id is null
    or not public.is_super_admin_aal2() then
    raise exception
      'Only an AAL2 Super Administrator can restore a finance record';
  end if;

  update public.expenses
  set deleted_at = null,
      deleted_by = null,
      deletion_reason = null,
      deleted_status = null
  where id = target_expense_id
    and deleted_at is not null;

  get diagnostics affected_count = row_count;
  if affected_count = 1 then
    return;
  end if;

  update public.expenses
  set status = 'active',
      void_reason = null,
      voided_by = null,
      voided_at = null
  where id = target_expense_id
    and deleted_at is null
    and status = 'void';

  get diagnostics affected_count = row_count;
  if affected_count <> 1 then
    raise exception 'Expense is neither deleted nor voided';
  end if;
end;
$$;

revoke all on function public.log_finance_export(text, date, date, boolean)
  from public, anon, authenticated, service_role;
drop function public.log_finance_export(text, date, date, boolean);

create or replace function public.log_finance_export(
  export_kind text,
  export_from date,
  export_through date,
  include_voided boolean,
  include_deleted boolean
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
  if actor_id is null
    or not public.has_finance_access('full') then
    raise exception
      'Full AAL2 finance access is required to export records';
  end if;

  if export_kind not in ('payments', 'expenses') then
    raise exception 'Unsupported finance export type';
  end if;

  if export_from is null
    or export_through is null
    or export_from > export_through
    or include_voided is null
    or include_deleted is null then
    raise exception
      'A valid export date range and include choices are required';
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
      'include_voided', include_voided,
      'include_deleted', include_deleted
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
  if actor_id is null
    or not public.is_login_staff() then
    raise exception 'A staff profile is required to request a receipt';
  end if;

  download_allowed :=
    public.has_finance_access('view')
    and exists (
      select 1
      from public.finance_receipts as receipt
      join public.expenses as expense
        on expense.id = receipt.expense_id
      where receipt.id = $1
        and receipt.upload_status = 'ready'
        and (
          expense.deleted_at is null
          or public.is_super_admin_aal2()
        )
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
      when download_allowed
      then 'finance.receipt.download_requested'
      else 'finance.receipt.download_denied'
    end,
    'finance_receipt',
    receipt_id,
    jsonb_build_object(
      'result',
      case
        when download_allowed
        then 'allowed'
        else 'denied'
      end
    )
  );

  return download_allowed;
end;
$$;

revoke all on function public.guard_finance_record_change()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_finance_record_change()
  from public, anon, authenticated, service_role;

revoke all on function public.soft_delete_finance_payment(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.soft_delete_finance_payment(uuid, text)
  to authenticated;

revoke all on function public.restore_finance_payment(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.restore_finance_payment(uuid)
  to authenticated;

revoke all on function public.soft_delete_finance_expense(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.soft_delete_finance_expense(uuid, text)
  to authenticated;

revoke all on function public.restore_finance_expense(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.restore_finance_expense(uuid)
  to authenticated;

revoke all on function public.log_finance_export(
  text,
  date,
  date,
  boolean,
  boolean
) from public, anon, authenticated, service_role;
grant execute on function public.log_finance_export(
  text,
  date,
  date,
  boolean,
  boolean
) to authenticated;

revoke all on function public.log_finance_receipt_download(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.log_finance_receipt_download(uuid)
  to authenticated;

commit;
