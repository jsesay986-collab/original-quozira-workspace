begin;

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  company_name text not null
    check (length(trim(company_name)) between 1 and 200),
  legal_name text
    check (legal_name is null or length(trim(legal_name)) <= 200),
  billing_email text
    check (billing_email is null or length(trim(billing_email)) <= 254),
  billing_address text
    check (billing_address is null or length(trim(billing_address)) <= 1000),
  country text
    check (country is null or length(trim(country)) <= 100),
  industry text
    check (industry is null or length(trim(industry)) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index clients_company_name_lower_idx
  on public.clients (lower(company_name));

create table public.client_staff_details (
  client_id uuid primary key
    references public.clients (id) on delete restrict,
  status text not null default 'lead'
    check (status in ('lead', 'active', 'paused', 'ended')),
  account_manager_id uuid
    references public.profiles (id) on delete restrict,
  internal_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index client_staff_details_account_manager_idx
  on public.client_staff_details (account_manager_id)
  where account_manager_id is not null;

create table public.client_users (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null
    references public.clients (id) on delete restrict,
  user_id uuid not null unique
    references public.profiles (id) on delete restrict,
  is_primary_contact boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, user_id)
);

create index client_users_client_id_idx
  on public.client_users (client_id);

create unique index client_users_one_primary_contact_per_client_uidx
  on public.client_users (client_id)
  where is_primary_contact;

create table public.staff_assignments (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null
    references public.profiles (id) on delete restrict,
  client_id uuid not null
    references public.clients (id) on delete restrict,
  assignment_role text not null
    check (assignment_role in ('manager', 'employee')),
  assigned_by uuid not null
    references public.profiles (id) on delete restrict,
  assigned_at timestamptz not null default now(),
  revoked_at timestamptz,
  updated_at timestamptz not null default now(),
  check (revoked_at is null or revoked_at >= assigned_at)
);

create unique index staff_assignments_active_pair_uidx
  on public.staff_assignments (employee_id, client_id)
  where revoked_at is null;

create index staff_assignments_client_active_idx
  on public.staff_assignments (client_id, employee_id)
  where revoked_at is null;

create trigger clients_set_updated_at
before update on public.clients
for each row
execute function public.set_updated_at();

create trigger client_staff_details_set_updated_at
before update on public.client_staff_details
for each row
execute function public.set_updated_at();

create trigger client_users_set_updated_at
before update on public.client_users
for each row
execute function public.set_updated_at();

create trigger staff_assignments_set_updated_at
before update on public.staff_assignments
for each row
execute function public.set_updated_at();

create function public.initialize_client_staff_details()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.client_staff_details (client_id)
  values (new.id);

  return new;
end;
$$;

create trigger clients_initialize_staff_details
after insert on public.clients
for each row
execute function public.initialize_client_staff_details();

revoke all on function public.initialize_client_staff_details()
  from public, anon, authenticated, service_role;

alter table public.clients enable row level security;
alter table public.client_staff_details enable row level security;
alter table public.client_users enable row level security;
alter table public.staff_assignments enable row level security;

revoke all on table public.clients
  from public, anon, authenticated, service_role;
revoke all on table public.client_staff_details
  from public, anon, authenticated, service_role;
revoke all on table public.client_users
  from public, anon, authenticated, service_role;
revoke all on table public.staff_assignments
  from public, anon, authenticated, service_role;

commit;
