begin;

do $preflight$
begin
  if to_regclass('public.connect_workspace_members') is null
    or to_regclass('public.profiles') is null
    or to_regprocedure('public.connect_can_access_workspace(uuid)') is null then
    raise exception 'Preflight failed: apply the Connect core migration first.';
  end if;
end;
$preflight$;

create or replace function public.connect_guard_conversation_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assigned_to is not null
    and not exists (
      select 1
      from public.connect_workspace_members as membership
      where membership.workspace_id = new.workspace_id
        and membership.profile_id = new.assigned_to
        and membership.active
        and membership.member_role <> 'viewer'
    )
    and not exists (
      select 1
      from public.profiles as profile
      where profile.id = new.assigned_to
        and profile.status = 'active'::public.profile_status
        and profile.role in (
          'super_admin'::public.app_role,
          'admin'::public.app_role
        )
    ) then
    raise exception 'The assigned agent must be an active member of this Connect workspace';
  end if;
  return new;
end;
$$;

revoke all on function public.connect_guard_conversation_assignment()
  from public, anon, authenticated, service_role;

commit;
