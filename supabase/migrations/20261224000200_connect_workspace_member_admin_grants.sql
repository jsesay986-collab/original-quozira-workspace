begin;

do $preflight$
begin
  if to_regclass('public.connect_workspace_members') is null
    or to_regprocedure('public.connect_can_manage_workspace(uuid)') is null then
    raise exception 'Preflight failed: apply the Connect core migration first.';
  end if;
end;
$preflight$;

grant insert (workspace_id, profile_id, member_role, active, capacity, created_by)
  on table public.connect_workspace_members to authenticated;
grant update (member_role, active, capacity)
  on table public.connect_workspace_members to authenticated;
grant delete on table public.connect_workspace_members to authenticated;

commit;
