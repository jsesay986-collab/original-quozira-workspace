begin;

do $preflight$
begin
  if to_regclass('public.notifications') is null
    or to_regclass('public.notification_preferences') is null
    or to_regclass('public.client_documents') is null
    or to_regclass('public.client_document_versions') is null
    or to_regclass('public.client_users') is null then
    raise exception
      'Preflight failed: Phase 6 notifications, Phase 8 documents, and client membership must exist.';
  end if;
end;
$preflight$;

alter table public.notification_preferences
  add column document_updates boolean not null default true;

alter table public.notifications
  drop constraint notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check check (type in (
    'ticket_created',
    'ticket_updated',
    'ticket_comment',
    'work_request_created',
    'work_request_updated',
    'chat_message',
    'assignment',
    'invoice_issued',
    'document_available'
  ));

create function public.notify_client_document_available()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  document_row public.client_documents%rowtype;
begin
  if tg_table_name = 'client_document_versions' then
    select *
      into document_row
      from public.client_documents
     where id = new.document_id;
    if not found then
      return new;
    end if;
  else
    document_row := new;
  end if;

  if document_row.visibility <> 'client_visible' then
    return new;
  end if;

  insert into public.notifications (
    recipient_id,
    type,
    title,
    body,
    entity_type,
    entity_id
  )
  select
    membership.user_id,
    'document_available',
    'Document available',
    'A new or updated document is available in your Documents workspace.',
    'client_document',
    document_row.id
  from public.client_users as membership
  join public.profiles as profile
    on profile.id = membership.user_id
   and profile.role = 'client'::public.app_role
   and profile.status = 'active'::public.profile_status
  left join public.notification_preferences as preference
    on preference.recipient_id = membership.user_id
  where membership.client_id = document_row.client_id
    and coalesce(preference.in_app_enabled, true)
    and coalesce(preference.document_updates, true);

  return new;
end;
$$;

create trigger client_documents_notify_on_visibility
after update of visibility on public.client_documents
for each row
when (
  old.visibility is distinct from new.visibility
  and new.visibility = 'client_visible'
)
execute function public.notify_client_document_available();

create trigger client_document_versions_notify_client
after insert on public.client_document_versions
for each row
execute function public.notify_client_document_available();

revoke all on function public.notify_client_document_available()
  from public, anon, authenticated, service_role;

commit;
