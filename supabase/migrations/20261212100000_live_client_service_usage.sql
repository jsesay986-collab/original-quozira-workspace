begin;

do $preflight$
begin
  if to_regclass('public.staff_work_timers') is null
    or to_regprocedure('public.client_monthly_service_usage(date)') is null then
    raise exception
      'Preflight failed: apply and verify the staff work-tracking migration first.';
  end if;
end;
$preflight$;

drop function public.client_monthly_service_usage(date);

create function public.client_monthly_service_usage(target_month date)
returns table (
  subscription_id uuid,
  service_id uuid,
  service_name text,
  hours_per_month numeric,
  billing_cycle text,
  hours_used numeric,
  hours_remaining numeric,
  has_active_timer boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with month_window as (
    select
      date_trunc('month', target_month::timestamp)::date as month_start,
      (date_trunc('month', target_month::timestamp) + interval '1 month')::date as next_month
  ),
  subscriptions as (
    select
      subscription.id,
      subscription.client_id,
      subscription.service_id,
      subscription.hours_per_month,
      subscription.billing_cycle,
      subscription.start_date
    from public.client_subscriptions as subscription
    cross join month_window
    where subscription.client_id in (select public.user_client_ids())
      and subscription.status = 'active'
      and subscription.start_date < month_window.next_month
      and (subscription.end_date is null or subscription.end_date >= month_window.month_start)
  ),
  recorded_usage as (
    select
      entry.subscription_id,
      sum(entry.hours) as hours_used
    from public.time_entries as entry
    join subscriptions
      on subscriptions.id = entry.subscription_id
    cross join month_window
    where entry.billable
      and entry.work_date >= case
        when subscriptions.billing_cycle = 'one_time' then subscriptions.start_date
        else month_window.month_start
      end
      and entry.work_date < month_window.next_month
    group by entry.subscription_id
  ),
  running_usage as (
    select
      timer.subscription_id,
      sum(
        round(
          extract(
            epoch from (
              statement_timestamp()
              - greatest(
                  timer.started_at,
                  case
                    when subscriptions.billing_cycle = 'one_time'
                      then subscriptions.start_date::timestamptz
                    else month_window.month_start::timestamptz
                  end
                )
            )
          )::numeric / 3600,
          4
        )
      ) as hours_used,
      count(*) > 0 as has_active_timer
    from public.staff_work_timers as timer
    join subscriptions
      on subscriptions.id = timer.subscription_id
    cross join month_window
    where timer.started_at < month_window.next_month
      and statement_timestamp() >= month_window.month_start::timestamptz
    group by timer.subscription_id
  )
  select
    subscription.id,
    subscription.service_id,
    service.name,
    subscription.hours_per_month,
    subscription.billing_cycle,
    (
      coalesce(recorded_usage.hours_used, 0)
      + coalesce(running_usage.hours_used, 0)
    )::numeric,
    greatest(
      subscription.hours_per_month
        - coalesce(recorded_usage.hours_used, 0)
        - coalesce(running_usage.hours_used, 0),
      0
    )::numeric,
    coalesce(running_usage.has_active_timer, false)
  from subscriptions as subscription
  join public.services as service
    on service.id = subscription.service_id
  left join recorded_usage
    on recorded_usage.subscription_id = subscription.id
  left join running_usage
    on running_usage.subscription_id = subscription.id
  where public.current_user_role() = 'client'::public.app_role
  order by service.name, subscription.id;
$$;

revoke all on function public.client_monthly_service_usage(date)
  from public, anon;
grant execute on function public.client_monthly_service_usage(date)
  to authenticated;

commit;
