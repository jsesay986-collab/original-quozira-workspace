begin;

do $preflight$
begin
  if to_regclass('public.connect_widgets') is null
    or to_regclass('public.connect_widget_domains') is null
    or to_regprocedure('public.connect_can_manage_workspace(uuid)') is null then
    raise exception 'Preflight failed: apply the Connect core migration first.';
  end if;
end;
$preflight$;

create index if not exists connect_rate_limit_windows_updated_idx
  on public.connect_rate_limit_windows (updated_at);

create or replace function public.connect_enforce_rate_limit(
  target_bucket_key text,
  target_limit integer,
  target_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_count integer;
begin
  if target_bucket_key is null
    or length(target_bucket_key) not between 1 and 256
    or target_limit not between 1 and 1000
    or target_window_seconds not between 1 and 86400 then
    raise exception 'Invalid rate limit parameters';
  end if;

  delete from public.connect_rate_limit_windows
   where updated_at < now() - interval '1 day';

  insert into public.connect_rate_limit_windows (
    bucket_key, window_started_at, request_count, updated_at
  )
  values (target_bucket_key, now(), 1, now())
  on conflict (bucket_key) do update
    set request_count = case
          when public.connect_rate_limit_windows.window_started_at
            <= now() - make_interval(secs => target_window_seconds)
          then 1
          else public.connect_rate_limit_windows.request_count + 1
        end,
        window_started_at = case
          when public.connect_rate_limit_windows.window_started_at
            <= now() - make_interval(secs => target_window_seconds)
          then now()
          else public.connect_rate_limit_windows.window_started_at
        end,
        updated_at = now()
  returning request_count into updated_count;

  return updated_count <= target_limit;
end;
$$;

grant insert (workspace_id, name, created_by, active)
  on table public.connect_widgets to authenticated;
grant update (active)
  on table public.connect_widgets to authenticated;

grant insert (workspace_id, widget_id, domain, active)
  on table public.connect_widget_domains to authenticated;
grant update (active)
  on table public.connect_widget_domains to authenticated;

commit;
