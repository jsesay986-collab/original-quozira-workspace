begin;

do $preflight$
begin
  if to_regclass('public.connect_conversations') is null
    or to_regclass('public.connect_messages') is null then
    raise exception 'Preflight failed: apply the Connect core migration first.';
  end if;
end;
$preflight$;

create table public.connect_typing_indicators (
  workspace_id uuid not null,
  conversation_id uuid not null,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now(),
  primary key (conversation_id, profile_id),
  foreign key (workspace_id, conversation_id)
    references public.connect_conversations (workspace_id, id) on delete cascade
);

create index connect_typing_indicators_expiry_idx
  on public.connect_typing_indicators (conversation_id, expires_at);

alter table public.connect_typing_indicators enable row level security;
revoke all on table public.connect_typing_indicators
  from public, anon, authenticated, service_role;
grant all on table public.connect_typing_indicators to service_role;

commit;
