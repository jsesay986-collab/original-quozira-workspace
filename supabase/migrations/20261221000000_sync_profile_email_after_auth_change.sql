do $preflight$
begin
  if to_regclass('auth.users') is null
    or to_regclass('public.profiles') is null then
    raise exception
      'Preflight failed: Auth users and Workspace profiles are required.';
  end if;
end;
$preflight$;

create or replace function public.sync_profile_email_after_auth_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not null and new.email is distinct from old.email then
    update public.profiles
    set email = new.email
    where id = new.id
      and email is distinct from new.email;
  end if;

  return new;
end;
$$;

revoke all on function public.sync_profile_email_after_auth_change()
  from public, anon, authenticated, service_role;

drop trigger if exists auth_users_sync_profile_email on auth.users;

create trigger auth_users_sync_profile_email
after update of email on auth.users
for each row
when (old.email is distinct from new.email)
execute function public.sync_profile_email_after_auth_change();
