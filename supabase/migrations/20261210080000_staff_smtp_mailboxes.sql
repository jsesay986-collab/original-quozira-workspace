begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.email_attempts') is null then
    raise exception 'Preflight failed: profiles and Phase 6 email_attempts are required.';
  end if;

  if to_regclass('public.staff_email_mailboxes') is not null
    or exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'email_attempts'
        and column_name = 'sender_profile_id'
    ) then
    raise exception 'Preflight failed: staff email mailbox migration has already been applied.';
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.email_attempts'::regclass
      and conname = 'email_attempts_template_type_check'
  ) then
    raise exception 'Preflight failed: expected Phase 6 email attempt constraint is missing.';
  end if;
end;
$preflight$;

alter table public.email_attempts
  add column sender_profile_id uuid references public.profiles (id) on delete set null;

alter table public.email_attempts
  drop constraint email_attempts_template_type_check;

alter table public.email_attempts
  add constraint email_attempts_template_type_check
  check (template_type in (
    'ticket_created',
    'ticket_updated',
    'ticket_comment',
    'work_request_created',
    'work_request_updated',
    'chat_message',
    'test_email',
    'manual_staff_email'
  ));

create index email_attempts_sender_created_idx
  on public.email_attempts (sender_profile_id, created_at desc)
  where template_type = 'manual_staff_email';

create table public.staff_email_mailboxes (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  smtp_host text not null check (
    smtp_host in ('smtp.zoho.eu', 'smtppro.zoho.eu')
  ),
  smtp_port integer not null check (smtp_port in (465, 587)),
  smtp_username text not null check (
    smtp_username = lower(trim(smtp_username))
    and length(smtp_username) between 3 and 254
  ),
  sender_email text not null check (
    sender_email = lower(trim(sender_email))
    and length(sender_email) between 3 and 254
    and sender_email = smtp_username
  ),
  password_ciphertext text not null check (length(password_ciphertext) > 0),
  password_nonce text not null check (length(password_nonce) = 16),
  password_auth_tag text not null check (length(password_auth_tag) = 24),
  configured_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger staff_email_mailboxes_set_updated_at
before update on public.staff_email_mailboxes
for each row
execute function public.set_updated_at();

alter table public.staff_email_mailboxes enable row level security;

revoke all on table public.staff_email_mailboxes
  from public, anon, authenticated, service_role;
grant all on table public.staff_email_mailboxes to service_role;

commit;
