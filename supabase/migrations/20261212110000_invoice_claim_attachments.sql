begin;

do $preflight$
begin
  if to_regclass('public.invoice_payment_claims') is null
    or to_regclass('public.client_users') is null
    or to_regclass('storage.buckets') is null
    or to_regclass('storage.objects') is null
    or to_regprocedure('public.has_finance_access(text)') is null then
    raise exception
      'Preflight failed: apply and verify invoice claims, client membership, finance access and Supabase Storage first.';
  end if;

  if to_regclass('public.invoice_payment_claim_attachments') is not null
    or exists (
      select 1 from storage.buckets
      where id = 'quozira-invoice-payment-proofs'
    )
    or exists (
      select 1
      from pg_catalog.pg_policy as policy
      where policy.polrelid = 'storage.objects'::regclass
        and policy.polname = 'invoice_payment_proofs_no_browser_access'
    ) then
    raise exception
      'Preflight failed: invoice payment proof objects already exist; inspect their state before proceeding.';
  end if;
end;
$preflight$;

create table public.invoice_payment_claim_attachments (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null unique
    references public.invoice_payment_claims (id) on delete restrict,
  uploaded_by uuid not null references public.profiles (id) on delete restrict,
  storage_path text not null unique,
  original_filename text not null
    check (length(trim(original_filename)) between 1 and 255),
  content_type text not null
    check (content_type in ('application/pdf', 'image/jpeg', 'image/png')),
  size_bytes bigint not null check (size_bytes between 1 and 4194304),
  upload_status text not null default 'ready'
    check (upload_status in ('ready', 'failed')),
  created_at timestamptz not null default now()
);

create index invoice_payment_claim_attachments_uploaded_by_idx
  on public.invoice_payment_claim_attachments (uploaded_by, created_at desc);

alter table public.invoice_payment_claim_attachments enable row level security;
revoke all on table public.invoice_payment_claim_attachments
  from public, anon, authenticated, service_role;
grant select on table public.invoice_payment_claim_attachments
  to authenticated;
grant all on table public.invoice_payment_claim_attachments
  to service_role;

create policy invoice_payment_claim_attachments_view
  on public.invoice_payment_claim_attachments
  for select to authenticated
  using (
    exists (
      select 1
      from public.invoice_payment_claims as claim
      where claim.id = invoice_payment_claim_attachments.claim_id
        and (
          claim.submitted_by = (select auth.uid())
          or exists (
            select 1
            from public.client_users as membership
            where membership.user_id = (select auth.uid())
              and membership.client_id = claim.client_id
          )
        )
    )
    or (select public.has_finance_access('full'))
  );

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'quozira-invoice-payment-proofs',
  'Quozira Invoice Payment Proofs',
  false,
  4194304,
  array['application/pdf', 'image/jpeg', 'image/png']::text[]
);

create policy invoice_payment_proofs_no_browser_access
  on storage.objects
  as restrictive
  for all
  to anon, authenticated
  using (bucket_id <> 'quozira-invoice-payment-proofs')
  with check (bucket_id <> 'quozira-invoice-payment-proofs');

commit;
