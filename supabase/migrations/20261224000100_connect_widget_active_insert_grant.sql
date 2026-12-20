begin;

do $preflight$
begin
  if to_regclass('public.connect_widgets') is null
    or to_regprocedure('public.connect_can_manage_workspace(uuid)') is null then
    raise exception 'Preflight failed: apply the Connect core migration first.';
  end if;
end;
$preflight$;

grant insert (active)
  on table public.connect_widgets to authenticated;

commit;
