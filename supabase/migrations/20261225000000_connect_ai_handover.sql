alter table public.connect_conversations
  add column if not exists ai_state text not null default 'AI_ACTIVE'
    check (ai_state in ('AI_ACTIVE', 'HANDOVER_REQUESTED', 'WAITING_FOR_AGENT', 'HUMAN_ACTIVE', 'RESOLVED')),
  add column if not exists escalation_reason text,
  add column if not exists escalation_summary text,
  add column if not exists customer_language text
    check (customer_language is null or customer_language in ('en', 'fr')),
  add column if not exists handover_requested_at timestamptz,
  add column if not exists handover_confirmed_at timestamptz,
  add column if not exists ai_updated_at timestamptz;
