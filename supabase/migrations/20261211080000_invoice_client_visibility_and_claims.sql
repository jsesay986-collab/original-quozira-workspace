begin;

do $preflight$
begin
  if to_regclass('public.invoices') is null
    or to_regclass('public.invoice_items') is null
    or to_regclass('public.client_users') is null
    or to_regclass('public.payments_received') is null
    or to_regprocedure('public.has_finance_access(text)') is null then
    raise exception 'Preflight failed: apply the foundation, client, finance, and Phase 7 migrations first.';
  end if;
end;
$preflight$;

create table public.invoice_payment_claims (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  client_id uuid not null references public.clients (id) on delete restrict,
  submitted_by uuid not null references public.profiles (id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  payment_method text not null check (
    payment_method in ('bank_transfer', 'card', 'mobile_money', 'cash', 'other')
  ),
  transaction_reference text not null
    check (length(trim(transaction_reference)) between 1 and 300),
  note text check (note is null or length(note) <= 5000),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles (id) on delete restrict,
  reviewed_at timestamptz,
  review_note text check (review_note is null or length(review_note) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index invoice_payment_claims_invoice_created_idx
  on public.invoice_payment_claims (invoice_id, created_at desc);
create index invoice_payment_claims_client_created_idx
  on public.invoice_payment_claims (client_id, created_at desc);
create index invoice_payment_claims_status_created_idx
  on public.invoice_payment_claims (status, created_at desc);

create trigger invoice_payment_claims_set_updated_at
before update on public.invoice_payment_claims
for each row execute function public.set_updated_at();

alter table public.invoice_payment_claims enable row level security;

revoke all on table public.invoice_payment_claims
  from public, anon, authenticated, service_role;
grant select, insert, update on table public.invoice_payment_claims
  to authenticated;
grant all on table public.invoice_payment_claims to service_role;

create policy invoices_client_view
  on public.invoices for select to authenticated
  using (
    exists (
      select 1
      from public.client_users membership
      where membership.user_id = (select auth.uid())
        and membership.client_id = invoices.client_id
    )
    and invoices.status <> 'draft'
  );

create policy invoice_items_client_view
  on public.invoice_items for select to authenticated
  using (
    exists (
      select 1
      from public.invoices invoice
      join public.client_users membership
        on membership.client_id = invoice.client_id
      where invoice.id = invoice_items.invoice_id
        and membership.user_id = (select auth.uid())
        and invoice.status <> 'draft'
    )
  );

create policy invoice_payment_claims_client_view
  on public.invoice_payment_claims for select to authenticated
  using (
    submitted_by = (select auth.uid())
    or exists (
      select 1
      from public.client_users membership
      where membership.user_id = (select auth.uid())
        and membership.client_id = invoice_payment_claims.client_id
    )
  );

create policy invoice_payment_claims_client_submit
  on public.invoice_payment_claims for insert to authenticated
  with check (
    submitted_by = (select auth.uid())
    and status = 'pending'
    and reviewed_by is null
    and reviewed_at is null
    and exists (
      select 1
      from public.client_users membership
      where membership.user_id = (select auth.uid())
        and membership.client_id = invoice_payment_claims.client_id
    )
    and exists (
      select 1
      from public.invoices invoice
      where invoice.id = invoice_payment_claims.invoice_id
        and invoice.client_id = invoice_payment_claims.client_id
        and invoice.status in ('sent', 'partial')
        and invoice.balance_due > 0
        and invoice.currency = invoice_payment_claims.currency
        and invoice_payment_claims.amount <= invoice.balance_due
    )
  );

create policy invoice_payment_claims_finance_review
  on public.invoice_payment_claims for all to authenticated
  using ((select public.has_finance_access('full')))
  with check ((select public.has_finance_access('full')));

commit;
