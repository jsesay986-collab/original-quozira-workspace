begin;

do $preflight$
begin
  if to_regclass('public.tickets') is null
    or to_regclass('public.ticket_comments') is null
    or to_regclass('storage.buckets') is null
    or to_regclass('storage.objects') is null then
    raise exception
      'Preflight failed: apply and verify the Phase 5 ticket schema and Supabase Storage first.';
  end if;

  if to_regclass('public.ticket_attachments') is not null
    or exists (
      select 1 from storage.buckets
      where id = 'quozira-ticket-attachments'
    )
    or exists (
      select 1
      from pg_catalog.pg_policy as policy
      where policy.polrelid = 'storage.objects'::regclass
        and policy.polname = 'ticket_attachments_no_browser_access'
    ) then
    raise exception
      'Preflight failed: ticket attachment objects already exist; inspect their state before proceeding.';
  end if;
end;
$preflight$;

create table public.ticket_attachments (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets (id) on delete restrict,
  uploaded_by uuid not null references public.profiles (id) on delete restrict,
  storage_path text not null unique,
  original_filename text not null check (length(trim(original_filename)) between 1 and 255),
  content_type text not null check (content_type in ('application/pdf', 'image/jpeg', 'image/png')),
  size_bytes bigint not null check (size_bytes between 1 and 5242880),
  is_internal boolean not null default false,
  created_at timestamptz not null default now()
);

create index ticket_attachments_ticket_created_idx
  on public.ticket_attachments (ticket_id, created_at, id);

alter table public.ticket_attachments enable row level security;
revoke all on table public.ticket_attachments
  from public, anon, authenticated, service_role;
grant all on table public.ticket_attachments to service_role;

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'quozira-ticket-attachments',
  'Quozira Ticket Attachments',
  false,
  5242880,
  array['application/pdf', 'image/jpeg', 'image/png']::text[]
);

create policy ticket_attachments_no_browser_access
  on storage.objects
  as restrictive
  for all
  to anon, authenticated
  using (bucket_id <> 'quozira-ticket-attachments')
  with check (bucket_id <> 'quozira-ticket-attachments');

commit;
