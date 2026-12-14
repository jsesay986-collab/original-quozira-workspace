begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.audit_logs') is null
    or to_regprocedure('public.current_user_role()') is null
    or to_regprocedure('public.is_staff()') is null then
    raise exception 'Preflight failed: apply the foundation migrations first.';
  end if;

  if to_regclass('public.office_policies') is not null
    or to_regclass('public.office_policy_acknowledgements') is not null then
    raise exception 'Preflight failed: office policy objects already exist; inspect migration state.';
  end if;
end;
$preflight$;

create table public.office_policies (
  id uuid primary key default gen_random_uuid(),
  title text not null
    check (length(trim(title)) between 1 and 200),
  category text not null default 'general'
    check (category in (
      'general', 'hr', 'finance', 'security', 'it', 'compliance', 'announcement'
    )),
  body text not null
    check (length(trim(body)) between 1 and 50000),
  version integer not null default 1
    check (version >= 1),
  effective_date date not null default current_date,
  status text not null default 'published'
    check (status in ('draft', 'published', 'archived')),
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  updated_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index office_policies_status_idx
  on public.office_policies (status, effective_date desc);

create unique index office_policies_title_version_uidx
  on public.office_policies (lower(title), version);

create table public.office_policy_acknowledgements (
  id uuid primary key default gen_random_uuid(),
  policy_id uuid not null
    references public.office_policies (id) on delete cascade,
  profile_id uuid not null
    references public.profiles (id) on delete cascade,
  policy_version integer not null
    check (policy_version >= 1),
  acknowledged_at timestamptz not null default now(),
  unique (policy_id, profile_id, policy_version)
);

create index office_policy_ack_profile_idx
  on public.office_policy_acknowledgements (profile_id);

create function public.guard_office_policy_authorship()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    if tg_op = 'INSERT' then
      new.created_by := auth.uid();
    end if;
    new.updated_by := auth.uid();
  end if;

  if tg_op = 'UPDATE' then
    if new.title is distinct from old.title
      or new.category is distinct from old.category
      or new.body is distinct from old.body then
      if old.status <> 'draft' then
        raise exception 'Published policies cannot be edited; publish a new version instead';
      end if;
    end if;
    if new.created_by is distinct from old.created_by then
      raise exception 'Policy creator is immutable';
    end if;
  end if;

  return new;
end;
$$;

create function public.stamp_policy_acknowledgement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Acknowledgement requires an authenticated user';
  end if;
  new.profile_id := auth.uid();

  if not exists (
    select 1 from public.office_policies p
    where p.id = new.policy_id
      and p.status = 'published'
      and p.version = new.policy_version
  ) then
    raise exception 'Can only acknowledge a published policy version';
  end if;

  return new;
end;
$$;

create trigger office_policies_authorship_guard
before insert or update on public.office_policies
for each row
execute function public.guard_office_policy_authorship();

create trigger office_policies_set_updated_at
before update on public.office_policies
for each row
execute function public.set_updated_at();

create trigger office_policy_ack_stamp
before insert on public.office_policy_acknowledgements
for each row
execute function public.stamp_policy_acknowledgement();

alter table public.office_policies enable row level security;
alter table public.office_policy_acknowledgements enable row level security;

revoke all on table
  public.office_policies,
  public.office_policy_acknowledgements
  from public, anon, authenticated, service_role;

grant select, insert, update on table public.office_policies to authenticated;
grant select, insert on table public.office_policy_acknowledgements to authenticated;

grant all on table
  public.office_policies,
  public.office_policy_acknowledgements
  to service_role;

create policy office_policies_select_staff
  on public.office_policies for select to authenticated
  using (
    (select public.is_staff())
    or (select public.current_user_role() = 'accountant'::public.app_role)
  );

create policy office_policies_insert_manager
  on public.office_policies for insert to authenticated
  with check (
    (select public.current_user_role() in (
      'super_admin'::public.app_role,
      'admin'::public.app_role,
      'manager'::public.app_role
    ))
  );

create policy office_policies_update_manager
  on public.office_policies for update to authenticated
  using (
    (select public.current_user_role() in (
      'super_admin'::public.app_role,
      'admin'::public.app_role,
      'manager'::public.app_role
    ))
  )
  with check (
    (select public.current_user_role() in (
      'super_admin'::public.app_role,
      'admin'::public.app_role,
      'manager'::public.app_role
    ))
  );

create policy office_policy_ack_select_own
  on public.office_policy_acknowledgements for select to authenticated
  using (
    profile_id = (select auth.uid())
    or (select public.current_user_role() in (
      'super_admin'::public.app_role,
      'admin'::public.app_role,
      'manager'::public.app_role
    ))
  );

create policy office_policy_ack_insert_own
  on public.office_policy_acknowledgements for insert to authenticated
  with check (true);

revoke all on function public.guard_office_policy_authorship()
  from public, anon, authenticated, service_role;
revoke all on function public.stamp_policy_acknowledgement()
  from public, anon, authenticated, service_role;

commit;
