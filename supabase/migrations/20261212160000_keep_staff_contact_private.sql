begin;

update public.profiles
   set client_email_visible = false,
       client_phone_visible = false
 where role <> 'client'::public.app_role
   and (client_email_visible or client_phone_visible);

alter table public.profiles
  add constraint profiles_staff_contact_private
  check (
    role = 'client'::public.app_role
    or (not client_email_visible and not client_phone_visible)
  );

revoke all on function public.set_profile_client_contact_visibility(uuid, boolean, boolean)
  from public, anon, authenticated, service_role;
drop function public.set_profile_client_contact_visibility(uuid, boolean, boolean);

commit;
