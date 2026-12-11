begin;

create table public.auth_action_rate_limits (
  action text not null check (action in ('login', 'password_reset')),
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  attempts integer not null check (attempts > 0),
  window_started_at timestamptz not null,
  window_ends_at timestamptz not null,
  primary key (action, key_hash)
);

alter table public.auth_action_rate_limits enable row level security;
create index auth_action_rate_limits_expiry_idx
  on public.auth_action_rate_limits (window_ends_at);
revoke all on table public.auth_action_rate_limits
  from public, anon, authenticated, service_role;
grant all on table public.auth_action_rate_limits to service_role;

create function public.consume_auth_action_rate_limit(
  target_action text,
  target_key_hash text,
  target_limit integer,
  target_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  allowed boolean;
  current_time_value timestamptz := now();
begin
  if target_action not in ('login', 'password_reset')
    or target_key_hash !~ '^[0-9a-f]{64}$'
    or target_limit < 1
    or target_window_seconds not between 60 and 86400 then
    raise exception 'Invalid authentication rate-limit parameters';
  end if;

  insert into public.auth_action_rate_limits as rate_limit (
    action,
    key_hash,
    attempts,
    window_started_at,
    window_ends_at
  ) values (
    target_action,
    target_key_hash,
    1,
    current_time_value,
    current_time_value + make_interval(secs => target_window_seconds)
  )
  on conflict (action, key_hash) do update
    set attempts = case
          when rate_limit.window_ends_at <= current_time_value then 1
          else rate_limit.attempts + 1
        end,
        window_started_at = case
          when rate_limit.window_ends_at <= current_time_value then current_time_value
          else rate_limit.window_started_at
        end,
        window_ends_at = case
          when rate_limit.window_ends_at <= current_time_value
            then current_time_value + make_interval(secs => target_window_seconds)
          else rate_limit.window_ends_at
        end
    where rate_limit.window_ends_at <= current_time_value
       or rate_limit.attempts < target_limit
  returning true into allowed;

  delete from public.auth_action_rate_limits
   where window_ends_at <= current_time_value
     and (action, key_hash) <> (target_action, target_key_hash);

  return coalesce(allowed, false);
end;
$$;

revoke all on function public.consume_auth_action_rate_limit(text, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_auth_action_rate_limit(text, text, integer, integer)
  to service_role;

commit;
