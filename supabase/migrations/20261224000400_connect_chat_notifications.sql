begin;

do $preflight$
begin
  if to_regclass('public.connect_messages') is null
    or to_regclass('public.connect_workspace_members') is null
    or to_regclass('public.notifications') is null
    or to_regclass('public.notification_preferences') is null
    or to_regprocedure(
      'public.create_in_app_notification(uuid,text,text,text,text,uuid)'
    ) is null then
    raise exception 'Preflight failed: apply Connect and Phase 6 notification migrations first.';
  end if;
end;
$preflight$;

create function public.notify_connect_visitor_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_recipient_id uuid;
begin
  if new.sender_type <> 'visitor' then
    return new;
  end if;

  for target_recipient_id in
    select profile.id
    from public.profiles as profile
    where profile.status = 'active'::public.profile_status
      and (
        profile.role in (
          'super_admin'::public.app_role,
          'admin'::public.app_role
        )
        or exists (
          select 1
          from public.connect_workspace_members as membership
          where membership.workspace_id = new.workspace_id
            and membership.profile_id = profile.id
            and membership.active
        )
      )
      and not exists (
        select 1
        from public.notification_preferences as preference
        where preference.recipient_id = profile.id
          and not preference.chat_messages
      )
  loop
    perform public.create_in_app_notification(
      target_recipient_id,
      'chat_message',
      'New website chat',
      left(new.content, 180),
      'connect_conversation',
      new.conversation_id
    );
  end loop;

  return new;
end;
$$;

revoke all on function public.notify_connect_visitor_message()
  from public, anon, authenticated, service_role;

create trigger connect_visitor_message_notification
after insert on public.connect_messages
for each row
execute function public.notify_connect_visitor_message();

commit;
