alter table public.connect_conversations
  add column if not exists ai_state text not null default 'AI_ACTIVE'
    check (ai_state in (
      'AI_ACTIVE',
      'HANDOVER_REQUESTED',
      'WAITING_FOR_AGENT',
      'HUMAN_ACTIVE',
      'RESOLVED'
    )),
  add column if not exists escalation_reason text,
  add column if not exists escalation_summary text,
  add column if not exists customer_language text
    check (customer_language is null or customer_language in ('en', 'fr')),
  add column if not exists handover_requested_at timestamptz,
  add column if not exists handover_confirmed_at timestamptz,
  add column if not exists ai_updated_at timestamptz;

create or replace function public.connect_sync_ai_human_state()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assigned_to is not null
     and new.assigned_to is distinct from old.assigned_to then
    new.ai_state := 'HUMAN_ACTIVE';
    new.ai_mode := 'human_only';
    new.handover_confirmed_at := coalesce(new.handover_confirmed_at, now());
  elsif new.status = 'resolved'
        and old.status is distinct from 'resolved' then
    new.ai_state := 'RESOLVED';
  elsif new.status = 'open'
        and old.status = 'resolved' then
    new.ai_state := 'AI_ACTIVE';
    new.ai_mode := 'ai_first';
  end if;
  new.ai_updated_at := now();
  return new;
end;
$$;

drop trigger if exists connect_sync_ai_human_state on public.connect_conversations;
create trigger connect_sync_ai_human_state
before update on public.connect_conversations
for each row execute function public.connect_sync_ai_human_state();
