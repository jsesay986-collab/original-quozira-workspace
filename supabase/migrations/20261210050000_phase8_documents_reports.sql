begin;

do $preflight$
begin
  if to_regclass('public.clients') is null
    or to_regclass('public.projects') is null
    or to_regclass('public.staff_assignments') is null
    or to_regclass('public.time_entries') is null
    or to_regclass('storage.buckets') is null
    or to_regclass('storage.objects') is null then
    raise exception
      'Preflight failed: apply the foundation, Phase 3, and Phase 4 migrations first.';
  end if;

  if to_regclass('public.client_documents') is not null
    or exists (
      select 1
      from storage.buckets
      where id = 'quozira-client-documents'
    ) then
    raise exception
      'Preflight failed: Phase 8 document objects already exist; inspect migration state.';
  end if;
end;
$preflight$;

create table public.client_documents (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete restrict,
  project_id uuid references public.projects (id) on delete restrict,
  title text not null check (length(trim(title)) between 1 and 200),
  category text not null check (category in (
    'contract',
    'proposal',
    'report',
    'deliverable',
    'evidence',
    'other'
  )),
  visibility text not null default 'internal'
    check (visibility in ('internal', 'client_visible')),
  uploaded_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.client_document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.client_documents (id) on delete cascade,
  version_number integer not null check (version_number between 1 and 1000),
  storage_path text not null unique,
  original_filename text not null check (length(trim(original_filename)) between 1 and 255),
  content_type text not null check (content_type in (
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/jpeg',
    'image/png'
  )),
  size_bytes bigint not null check (size_bytes between 1 and 10485760),
  uploaded_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (document_id, version_number)
);

create index client_documents_client_project_idx
  on public.client_documents (client_id, project_id, created_at desc);
create index client_document_versions_document_idx
  on public.client_document_versions (document_id, version_number desc);

create trigger client_documents_set_updated_at
before update on public.client_documents
for each row execute function public.set_updated_at();

create function public.validate_client_document_scope()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.project_id is not null and not exists (
    select 1
    from public.projects as project
    where project.id = new.project_id
      and project.client_id = new.client_id
  ) then
    raise exception 'A document project must belong to the document client';
  end if;
  return new;
end;
$$;

create trigger client_documents_scope_guard
before insert or update of client_id, project_id on public.client_documents
for each row execute function public.validate_client_document_scope();

alter table public.client_documents enable row level security;
alter table public.client_document_versions enable row level security;

revoke all on table public.client_documents,
  public.client_document_versions
  from public, anon, authenticated, service_role;
grant all on table public.client_documents,
  public.client_document_versions
  to service_role;
grant select, insert, update on table public.client_documents to authenticated;
grant select, insert on table public.client_document_versions to authenticated;

create policy client_documents_select_authorized
  on public.client_documents
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (
      (select public.current_user_role()) in (
        'manager'::public.app_role,
        'employee'::public.app_role
      )
      and (select public.is_assigned_to_client(client_id))
    )
    or (
      visibility = 'client_visible'
      and client_id in (select public.user_client_ids())
    )
  );

create policy client_documents_insert_staff
  on public.client_documents
  for insert
  to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and (
      (select public.is_admin())
      or (
        (select public.current_user_role()) in (
          'manager'::public.app_role,
          'employee'::public.app_role
        )
        and (select public.is_assigned_to_client(client_id))
      )
    )
  );

create policy client_documents_update_staff
  on public.client_documents
  for update
  to authenticated
  using (
    (select public.is_admin())
    or (
      (select public.current_user_role()) in (
        'manager'::public.app_role,
        'employee'::public.app_role
      )
      and (select public.is_assigned_to_client(client_id))
    )
  )
  with check (
    (select public.is_admin())
    or (
      (select public.current_user_role()) in (
        'manager'::public.app_role,
        'employee'::public.app_role
      )
      and (select public.is_assigned_to_client(client_id))
    )
  );

create policy document_versions_select_authorized
  on public.client_document_versions
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.client_documents as document
      where document.id = document_id
        and (
          (select public.is_admin())
          or (
            (select public.current_user_role()) in (
              'manager'::public.app_role,
              'employee'::public.app_role
            )
            and (select public.is_assigned_to_client(document.client_id))
          )
          or (
            document.visibility = 'client_visible'
            and document.client_id in (select public.user_client_ids())
          )
        )
    )
  );

create policy document_versions_insert_staff
  on public.client_document_versions
  for insert
  to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and exists (
      select 1
      from public.client_documents as document
      where document.id = document_id
        and (
          (select public.is_admin())
          or (
            (select public.current_user_role()) in (
              'manager'::public.app_role,
              'employee'::public.app_role
            )
            and (select public.is_assigned_to_client(document.client_id))
          )
        )
    )
  );

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'quozira-client-documents',
  'Quozira Client Documents',
  false,
  10485760,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/jpeg',
    'image/png'
  ]::text[]
);

create policy client_documents_no_browser_access
  on storage.objects
  as restrictive
  for all
  to anon, authenticated
  using (bucket_id <> 'quozira-client-documents')
  with check (bucket_id <> 'quozira-client-documents');

commit;
