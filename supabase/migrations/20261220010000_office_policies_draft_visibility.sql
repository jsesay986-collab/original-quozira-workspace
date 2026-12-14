begin;

do $preflight$
begin
  if to_regclass('public.office_policies') is null then
    raise exception 'Preflight failed: office_policies does not exist; apply 20261220000000_office_policies.sql first.';
  end if;
end;
$preflight$;

drop policy office_policies_select_staff on public.office_policies;

create policy office_policies_select_staff
  on public.office_policies for select to authenticated
  using (
    status = 'published'
    or (select public.current_user_role() in (
      'super_admin'::public.app_role,
      'admin'::public.app_role,
      'manager'::public.app_role
    ))
  );

commit;
