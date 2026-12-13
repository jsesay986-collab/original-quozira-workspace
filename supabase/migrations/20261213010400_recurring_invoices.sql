begin;

do $preflight$
begin
  if to_regclass('public.invoices') is null
    or to_regclass('public.invoice_items') is null
    or to_regclass('public.finance_document_sequences') is null
    or to_regprocedure('public.next_finance_document_number(text,text)') is null
    or to_regprocedure('public.has_finance_access(text)') is null then
    raise exception 'Preflight failed: apply and verify Phase 7 invoice migrations first.';
  end if;

  if to_regclass('public.recurring_invoice_schedules') is not null
    or to_regclass('public.recurring_invoice_runs') is not null then
    raise exception 'Preflight failed: recurring invoice objects already exist.';
  end if;
end;
$preflight$;

create table public.recurring_invoice_schedules (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete restrict,
  name text not null check (length(btrim(name)) between 1 and 200),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  frequency text not null check (frequency in ('monthly')),
  start_date date not null,
  end_date date,
  next_run_date date not null,
  due_in_days integer not null check (due_in_days between 0 and 365),
  tax_percent numeric(5,2) not null default 0 check (tax_percent between 0 and 100),
  active boolean not null default true,
  last_generated_at timestamptz,
  created_by uuid not null references public.profiles (id) on delete restrict,
  updated_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date),
  check (next_run_date >= start_date)
);

create table public.recurring_invoice_lines (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.recurring_invoice_schedules (id) on delete cascade,
  description text not null check (length(btrim(description)) between 1 and 2000),
  quantity numeric(12,3) not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  sort_order integer not null default 0 check (sort_order >= 0)
);

create table public.recurring_invoice_runs (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.recurring_invoice_schedules (id) on delete restrict,
  run_date date not null,
  invoice_id uuid references public.invoices (id) on delete restrict,
  status text not null check (status in ('generated', 'failed')),
  error_code text,
  created_at timestamptz not null default now(),
  unique (schedule_id, run_date)
);

create index recurring_invoice_schedules_due_idx
  on public.recurring_invoice_schedules (active, next_run_date);
create index recurring_invoice_runs_schedule_run_idx
  on public.recurring_invoice_runs (schedule_id, run_date desc);

create trigger recurring_invoice_schedules_set_updated_at
before update on public.recurring_invoice_schedules
for each row execute function public.set_updated_at();

alter table public.recurring_invoice_schedules enable row level security;
alter table public.recurring_invoice_lines enable row level security;
alter table public.recurring_invoice_runs enable row level security;

revoke all on table
  public.recurring_invoice_schedules,
  public.recurring_invoice_lines,
  public.recurring_invoice_runs
  from public, anon, authenticated, service_role;
grant select, insert, update on public.recurring_invoice_schedules to authenticated;
grant select, insert, update on public.recurring_invoice_lines to authenticated;
grant select, insert on public.recurring_invoice_runs to authenticated;
grant all on table
  public.recurring_invoice_schedules,
  public.recurring_invoice_lines,
  public.recurring_invoice_runs
  to service_role;

create policy recurring_schedules_finance
  on public.recurring_invoice_schedules for all to authenticated
  using ((select public.has_finance_access('full')))
  with check ((select public.has_finance_access('full')));

create policy recurring_lines_finance
  on public.recurring_invoice_lines for all to authenticated
  using (
    exists (
      select 1
      from public.recurring_invoice_schedules schedule
      where schedule.id = schedule_id
        and (select public.has_finance_access('full'))
    )
  )
  with check (
    exists (
      select 1
      from public.recurring_invoice_schedules schedule
      where schedule.id = schedule_id
        and (select public.has_finance_access('full'))
    )
  );

create policy recurring_runs_finance
  on public.recurring_invoice_runs for select to authenticated
  using ((select public.has_finance_access('view')));

create function public.generate_due_recurring_invoices()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  schedule_row public.recurring_invoice_schedules%rowtype;
  invoice_id uuid;
  invoice_number text;
  subtotal_value numeric(12,2);
  tax_value numeric(12,2);
  total_value numeric(12,2);
  generated_count integer := 0;
  sequence_prefix text;
  sequence_number bigint;
begin
  if (select auth.role()) is distinct from 'service_role' then
    raise exception 'Recurring invoice generation is restricted to the server scheduler';
  end if;

  for schedule_row in
    select *
    from public.recurring_invoice_schedules
    where active
      and next_run_date <= current_date
      and (end_date is null or next_run_date <= end_date)
    order by next_run_date
    for update
  loop
    begin
      select coalesce(sum(quantity * unit_price), 0)
      into subtotal_value
      from public.recurring_invoice_lines
      where schedule_id = schedule_row.id;

      tax_value := round(subtotal_value * schedule_row.tax_percent / 100, 2);
      total_value := subtotal_value + tax_value;

      perform pg_advisory_xact_lock(7438201, 3);
      select prefix, current_number + 1
      into sequence_prefix, sequence_number
      from public.finance_document_sequences
      where document_type = 'invoice'
      for update;

      update public.finance_document_sequences
      set prefix = sequence_prefix,
          current_number = sequence_number
      where document_type = 'invoice';

      invoice_number := sequence_prefix || '-' || lpad(sequence_number::text, 6, '0');

      insert into public.invoices (
        invoice_number, client_id, status, issue_date, due_date,
        currency, subtotal, tax_total, total, amount_paid, balance_due,
        created_by, updated_by
      ) values (
        invoice_number,
        schedule_row.client_id,
        'sent',
        schedule_row.next_run_date,
        schedule_row.next_run_date + schedule_row.due_in_days,
        schedule_row.currency,
        subtotal_value,
        tax_value,
        total_value,
        0,
        total_value,
        schedule_row.created_by,
        schedule_row.updated_by
      )
      returning id into invoice_id;

      insert into public.invoice_items (
        invoice_id, description, quantity, unit_price, line_total, sort_order
      )
      select
        invoice_id,
        line.description,
        line.quantity,
        line.unit_price,
        round(line.quantity * line.unit_price, 2),
        line.sort_order
      from public.recurring_invoice_lines line
      where line.schedule_id = schedule_row.id;

      insert into public.recurring_invoice_runs (
        schedule_id, run_date, invoice_id, status
      ) values (
        schedule_row.id, schedule_row.next_run_date, invoice_id, 'generated'
      );

      update public.recurring_invoice_schedules
      set next_run_date =
            (schedule_row.next_run_date + interval '1 month')::date,
          last_generated_at = now(),
          updated_by = schedule_row.updated_by
      where id = schedule_row.id;

      generated_count := generated_count + 1;
    exception when others then
      insert into public.recurring_invoice_runs (
        schedule_id, run_date, status, error_code
      ) values (
        schedule_row.id,
        schedule_row.next_run_date,
        'failed',
        sqlstate
      );
    end;
  end loop;

  return generated_count;
end;
$$;

revoke all on function public.generate_due_recurring_invoices()
  from public, anon, authenticated, service_role;
grant execute on function public.generate_due_recurring_invoices()
  to service_role;

commit;
