begin;

create table public.mobile_auth_sessions (
  session_id uuid primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  authenticated_at timestamptz not null default now(),
  pin_bypass_available boolean not null default true
);

comment on table public.mobile_auth_sessions is
  'Expired rows are retained so an existing session cannot restart its 14-day window.';

alter table public.mobile_auth_sessions enable row level security;
revoke all on table public.mobile_auth_sessions
  from public, anon, authenticated, service_role;

create function public.register_mobile_auth_session()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  current_session_id uuid :=
    nullif(auth.jwt() ->> 'session_id', '')::uuid;
begin
  if actor_id is null or current_session_id is null then
    raise exception 'An authenticated session is required';
  end if;

  if not exists (
    select 1
      from public.profiles
     where id = actor_id
       and status = 'active'
  ) then
    raise exception 'An active profile is required';
  end if;

  insert into public.mobile_auth_sessions (
    session_id,
    profile_id
  ) values (
    current_session_id,
    actor_id
  )
  on conflict (session_id) do nothing;

  return found;
end;
$$;

create function public.is_mobile_auth_session_valid()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.mobile_auth_sessions
     where session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid
       and profile_id = auth.uid()
       and authenticated_at >= now() - interval '14 days'
  );
$$;

create function public.consume_mobile_pin_login_bypass()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  current_session_id uuid :=
    nullif(auth.jwt() ->> 'session_id', '')::uuid;
begin
  if actor_id is null or current_session_id is null then
    return false;
  end if;

  update public.mobile_auth_sessions
     set pin_bypass_available = false
   where session_id = current_session_id
     and profile_id = actor_id
     and pin_bypass_available;

  return found;
end;
$$;

revoke all on function public.register_mobile_auth_session()
  from public, anon, authenticated, service_role;
revoke all on function public.is_mobile_auth_session_valid()
  from public, anon, authenticated, service_role;
revoke all on function public.consume_mobile_pin_login_bypass()
  from public, anon, authenticated, service_role;

grant execute on function public.register_mobile_auth_session()
  to authenticated;
grant execute on function public.is_mobile_auth_session_valid()
  to authenticated;
grant execute on function public.consume_mobile_pin_login_bypass()
  to authenticated;

commit;
