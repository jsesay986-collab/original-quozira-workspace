begin;

do $preflight$
begin
  if to_regclass('public.bank_accounts') is null
    or to_regclass('public.bank_transactions') is null
    or to_regclass('public.profiles') is null
    or to_regclass('public.audit_logs') is null
    or to_regprocedure('public.has_finance_access(text)') is null then
    raise exception
      'Preflight failed: apply the bank accounts migration and finance access migrations first.';
  end if;

  if to_regclass('public.bank_import_batches') is not null
    or exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'bank_transactions'
        and column_name = 'import_batch_id'
    ) then
    raise exception
      'Preflight failed: bank import objects already exist; inspect migration state.';
  end if;
end;
$preflight$;

create table public.bank_import_batches (
  id uuid primary key default gen_random_uuid(),
  bank_account_id uuid not null
    references public.bank_accounts (id) on delete restrict,
  file_name text not null
    check (length(trim(file_name)) between 1 and 300),
  row_count integer not null check (row_count >= 0),
  imported_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);

create index bank_import_batches_account_idx
  on public.bank_import_batches (bank_account_id, created_at desc);

alter table public.bank_transactions
  add column import_batch_id uuid
    references public.bank_import_batches (id) on delete set null;

create index bank_transactions_import_batch_idx
  on public.bank_transactions (import_batch_id)
  where import_batch_id is not null;

create function public.audit_bank_import_batch()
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
    'finance.bank_import.created',
    'bank_import_batch',
    new.id,
    null,
    jsonb_build_object(
      'bank_account_id', new.bank_account_id,
      'file_name', new.file_name,
      'row_count', new.row_count
    )
  );

  return new;
end;
$$;

create trigger bank_import_batches_audit
  after insert on public.bank_import_batches
  for each row
  execute function public.audit_bank_import_batch();

alter table public.bank_import_batches enable row level security;

revoke all on table public.bank_import_batches
  from public, anon, authenticated, service_role;

grant select, insert on table public.bank_import_batches to authenticated;

grant all on table public.bank_import_batches to service_role;

create policy bank_import_batches_select_finance
  on public.bank_import_batches for select to authenticated
  using ((select public.has_finance_access('view')));

create policy bank_import_batches_insert_finance
  on public.bank_import_batches for insert to authenticated
  with check ((select public.has_finance_access('full')));

revoke all on function public.audit_bank_import_batch()
  from public, anon, authenticated, service_role;

commit;
