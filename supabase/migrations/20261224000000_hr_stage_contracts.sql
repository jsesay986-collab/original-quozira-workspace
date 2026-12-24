create table public.hr_stage_contracts (
  id uuid primary key default gen_random_uuid(),
  contract_number text not null unique,
  contract_type text not null
    check (contract_type in (
      'Internship / stage',
      'Permanent / CDI',
      'Fixed-term / CDD',
      'Probation / trial',
      'Consultancy / service',
      'Part-time',
      'Temporary / casual'
    )),
  employee_name text not null,
  position text not null,
  manager_id uuid references public.profiles (id) on delete restrict,
  start_date date not null,
  end_date date not null,
  monthly_allowance numeric(14,2),
  currency text not null default 'XOF',
  fields jsonb not null default '{}'::jsonb,
  status text not null default 'draft'
    check (status in ('draft', 'final')),
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create index hr_stage_contracts_manager_idx
  on public.hr_stage_contracts (manager_id, created_at desc);

alter table public.hr_stage_contracts enable row level security;
revoke all on table public.hr_stage_contracts from anon, authenticated;
grant select, insert, update on table public.hr_stage_contracts to authenticated;

create policy hr_stage_contracts_select_assigned
  on public.hr_stage_contracts for select to authenticated
  using (
    public.is_admin()
    or manager_id = (select auth.uid())
    or created_by = (select auth.uid())
  );

create policy hr_stage_contracts_insert_manager
  on public.hr_stage_contracts for insert to authenticated
  with check (
    public.is_admin()
    or (select public.current_user_role()) = 'manager'::public.app_role
  );

create policy hr_stage_contracts_update_assigned
  on public.hr_stage_contracts for update to authenticated
  using (
    public.is_admin()
    or manager_id = (select auth.uid())
    or created_by = (select auth.uid())
  )
  with check (
    public.is_admin()
    or manager_id = (select auth.uid())
    or created_by = (select auth.uid())
  );
