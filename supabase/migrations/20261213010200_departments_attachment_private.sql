begin;

do $preflight$
begin
  if to_regclass('public.departments') is null
    or to_regclass('public.tickets') is null
    or to_regclass('storage.buckets') is null
    or to_regclass('storage.objects') is null then
    raise exception 'Preflight failed: apply department and Storage prerequisites first.';
  end if;

  if to_regclass('public.department_ticket_attachments') is not null
    or exists (
      select 1 from storage.buckets
      where id = 'quozira-department-attachments'
    ) then
    raise exception 'Preflight failed: department attachment objects already exist.';
  end if;
end;
$preflight$;

create table public.department_ticket_attachments (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets (id) on delete restrict,
  uploaded_by uuid not null references public.profiles (id) on delete restrict,
  storage_path text not null unique,
  original_filename text not null check (length(btrim(original_filename)) between 1 and 255),
  content_type text not null check (content_type in ('application/pdf', 'image/jpeg', 'image/png')),
  size_bytes bigint not null check (size_bytes between 1 and 5242880),
  is_internal boolean not null default false,
  created_at timestamptz not null default now()
);

create index department_ticket_attachments_ticket_created_idx
  on public.department_ticket_attachments (ticket_id, created_at, id);

alter table public.department_ticket_attachments enable row level security;

revoke all on table public.department_ticket_attachments
  from public, anon, authenticated, service_role;
grant select on public.department_ticket_attachments to authenticated;
grant all on table public.department_ticket_attachments to service_role;

create policy department_ticket_attachments_select
  on public.department_ticket_attachments for select to authenticated
  using (
    (
      not is_internal
      and exists (
        select 1
        from public.tickets as ticket
        where ticket.id = ticket_id
          and ticket.client_id in (select public.user_client_ids())
      )
    )
    or (
      ((select auth.jwt()) ->> 'aal') = 'aal2'
      and exists (
        select 1
        from public.tickets as ticket
        where ticket.id = ticket_id
          and (select public.has_department_access(ticket.department_id))
      )
    )
  );

insert into storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
)
values (
  'quozira-department-attachments',
  'Quozira Department Attachments',
  false,
  5242880,
  array['application/pdf', 'image/jpeg', 'image/png']::text[]
);

create policy department_attachments_no_browser_access
  on storage.objects
  as restrictive
  for all
  to anon, authenticated
  using (bucket_id <> 'quozira-department-attachments')
  with check (bucket_id <> 'quozira-department-attachments');

commit;
