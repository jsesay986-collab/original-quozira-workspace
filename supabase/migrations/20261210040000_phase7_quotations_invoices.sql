begin;

do $preflight$
begin
  if to_regprocedure('public.has_finance_access(text)') is null
    or to_regclass('public.clients') is null
    or to_regclass('public.payments_received') is null then
    raise exception
      'Preflight failed: apply and verify the foundation, finance, and Phase 3B records migrations first.';
  end if;

  if to_regclass('public.quotations') is not null
    or to_regclass('public.invoices') is not null
    or to_regclass('public.finance_document_sequences') is not null then
    raise exception
      'Preflight failed: Phase 7 document objects already exist; inspect migration state.';
  end if;
end;
$preflight$;

create table public.quotations (
  id uuid primary key default gen_random_uuid(),
  quotation_number text not null unique,
  client_id uuid not null references public.clients (id) on delete restrict,
  status text not null default 'draft'
    check (status in ('draft', 'sent', 'accepted', 'declined', 'expired')),
  issue_date date not null,
  expiry_date date not null check (expiry_date >= issue_date),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  tax_total numeric(12,2) not null default 0 check (tax_total >= 0),
  total numeric(12,2) not null default 0 check (total >= 0),
  notes text check (notes is null or length(notes) <= 8000),
  created_by uuid not null references public.profiles (id) on delete restrict,
  updated_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.quotation_items (
  id uuid primary key default gen_random_uuid(),
  quotation_id uuid not null references public.quotations (id) on delete cascade,
  description text not null check (length(trim(description)) between 1 and 2000),
  quantity numeric(12,3) not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  line_total numeric(12,2) not null check (line_total >= 0),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now()
);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  quotation_id uuid references public.quotations (id) on delete set null,
  client_id uuid not null references public.clients (id) on delete restrict,
  status text not null default 'draft'
    check (status in ('draft', 'sent', 'partial', 'paid', 'void')),
  issue_date date not null,
  due_date date not null check (due_date >= issue_date),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  tax_total numeric(12,2) not null default 0 check (tax_total >= 0),
  total numeric(12,2) not null default 0 check (total >= 0),
  amount_paid numeric(12,2) not null default 0 check (amount_paid >= 0),
  balance_due numeric(12,2) not null default 0 check (balance_due >= 0),
  notes text check (notes is null or length(notes) <= 8000),
  created_by uuid not null references public.profiles (id) on delete restrict,
  updated_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  description text not null check (length(trim(description)) between 1 and 2000),
  quantity numeric(12,3) not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  line_total numeric(12,2) not null check (line_total >= 0),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now()
);

create table public.finance_document_sequences (
  document_type text primary key check (document_type in ('quotation', 'invoice')),
  prefix text not null check (length(trim(prefix)) between 1 and 20),
  current_number bigint not null default 0 check (current_number >= 0)
);

insert into public.finance_document_sequences (document_type, prefix)
values ('quotation', 'QUO'), ('invoice', 'INV');

create index quotations_client_issue_idx
  on public.quotations (client_id, issue_date desc);
create index invoices_client_issue_idx
  on public.invoices (client_id, issue_date desc);
create index invoices_status_due_idx
  on public.invoices (status, due_date);

create trigger quotations_set_updated_at
before update on public.quotations
for each row execute function public.set_updated_at();

create trigger invoices_set_updated_at
before update on public.invoices
for each row execute function public.set_updated_at();

create function public.next_finance_document_number(
  target_document_type text,
  target_prefix text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  prefix_value text;
  next_number bigint;
begin
  if not public.has_finance_access('full') then
    raise exception 'AAL2 finance access is required';
  end if;

  if target_document_type not in ('quotation', 'invoice') then
    raise exception 'Unknown finance document type';
  end if;

  perform pg_advisory_xact_lock(
    7438201,
    case target_document_type when 'quotation' then 2 else 3 end
  );

  select prefix, current_number + 1
  into prefix_value, next_number
  from public.finance_document_sequences
  where document_type = target_document_type
  for update;

  if target_prefix is not null
    and length(trim(target_prefix)) between 1 and 20 then
    prefix_value := upper(trim(target_prefix));
  end if;

  update public.finance_document_sequences
  set prefix = prefix_value,
      current_number = next_number
  where document_type = target_document_type;

  return prefix_value || '-' || lpad(next_number::text, 6, '0');
end;
$$;

alter table public.quotations enable row level security;
alter table public.quotation_items enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.finance_document_sequences enable row level security;

revoke all on table public.quotations, public.quotation_items,
  public.invoices, public.invoice_items, public.finance_document_sequences
  from public, anon, authenticated, service_role;
grant all on table public.quotations, public.quotation_items,
  public.invoices, public.invoice_items, public.finance_document_sequences
  to service_role;
grant select on table public.quotations, public.quotation_items,
  public.invoices, public.invoice_items to authenticated;
grant insert, update on table public.quotations, public.quotation_items,
  public.invoices, public.invoice_items to authenticated;

create policy quotations_finance_view
  on public.quotations for select to authenticated
  using ((select public.has_finance_access('view')));
create policy quotations_finance_edit
  on public.quotations for all to authenticated
  using ((select public.has_finance_access('full')))
  with check ((select public.has_finance_access('full')));

create policy quotation_items_finance_view
  on public.quotation_items for select to authenticated
  using (
    exists (
      select 1 from public.quotations quote
      where quote.id = quotation_id
        and (select public.has_finance_access('view'))
    )
  );
create policy quotation_items_finance_edit
  on public.quotation_items for all to authenticated
  using ((select public.has_finance_access('full')))
  with check ((select public.has_finance_access('full')));

create policy invoices_finance_view
  on public.invoices for select to authenticated
  using ((select public.has_finance_access('view')));
create policy invoices_finance_edit
  on public.invoices for all to authenticated
  using ((select public.has_finance_access('full')))
  with check ((select public.has_finance_access('full')));

create policy invoice_items_finance_view
  on public.invoice_items for select to authenticated
  using (
    exists (
      select 1 from public.invoices invoice
      where invoice.id = invoice_id
        and (select public.has_finance_access('view'))
    )
  );
create policy invoice_items_finance_edit
  on public.invoice_items for all to authenticated
  using ((select public.has_finance_access('full')))
  with check ((select public.has_finance_access('full')));

revoke all on function public.next_finance_document_number(text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.next_finance_document_number(text, text)
  to authenticated;

commit;
