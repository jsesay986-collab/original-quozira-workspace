begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
    or to_regclass('public.audit_logs') is null
    or to_regprocedure('public.current_user_role()') is null
    or to_regprocedure('public.is_admin()') is null
    or to_regprocedure('public.is_staff()') is null
    or to_regprocedure('public.can_manage_hr()') is null then
    raise exception
      'Preflight failed: apply the foundation, staff profile and HR leave migrations first.';
  end if;

  if to_regclass('public.hr_job_openings') is not null
    or to_regclass('public.hr_candidates') is not null
    or to_regclass('public.hr_onboarding_items') is not null
    or to_regclass('public.hr_performance_reviews') is not null then
    raise exception
      'Preflight failed: HR lifecycle objects already exist; inspect migration state.';
  end if;
end;
$preflight$;

create table public.hr_job_openings (
  id uuid primary key default gen_random_uuid(),
  title text not null
    check (length(trim(title)) between 1 and 200),
  department text
    check (department is null or length(department) <= 120),
  description text
    check (description is null or length(description) <= 8000),
  status text not null default 'draft'
    check (status in ('draft', 'open', 'on_hold', 'closed')),
  hiring_manager_id uuid
    references public.profiles (id) on delete restrict,
  opened_at date,
  closed_at date,
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    status <> 'open'
    or (opened_at is not null and closed_at is null)
  ),
  check (closed_at is null or opened_at is null or closed_at >= opened_at)
);

create index hr_job_openings_status_idx
  on public.hr_job_openings (status, created_at desc);

create table public.hr_candidates (
  id uuid primary key default gen_random_uuid(),
  job_opening_id uuid
    references public.hr_job_openings (id) on delete restrict,
  full_name text not null
    check (length(trim(full_name)) between 1 and 200),
  email text
    check (email is null or length(email) <= 320),
  phone text
    check (phone is null or length(phone) <= 60),
  position text not null
    check (length(trim(position)) between 1 and 200),
  source text
    check (source is null or length(source) <= 120),
  stage text not null default 'applied'
    check (stage in (
      'applied', 'screening', 'interview', 'offer',
      'hired', 'rejected', 'withdrawn'
    )),
  stage_note text
    check (stage_note is null or length(stage_note) <= 2000),
  employee_id uuid
    references public.profiles (id) on delete restrict,
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    stage <> 'hired'
    or employee_id is not null
  ),
  check (
    stage not in ('rejected', 'withdrawn')
    or (stage_note is not null and length(trim(stage_note)) > 0)
  )
);

create index hr_candidates_stage_idx
  on public.hr_candidates (stage, created_at desc);
create index hr_candidates_job_opening_idx
  on public.hr_candidates (job_opening_id);
create index hr_candidates_employee_idx
  on public.hr_candidates (employee_id)
  where employee_id is not null;

create table public.hr_onboarding_items (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null
    references public.profiles (id) on delete restrict,
  label text not null
    check (length(trim(label)) between 1 and 300),
  category text not null default 'general'
    check (category in ('general', 'it', 'hr', 'finance', 'compliance')),
  is_done boolean not null default false,
  is_required boolean not null default true,
  due_date date,
  completed_at timestamptz,
  completed_by uuid
    references public.profiles (id) on delete restrict,
  sort_order integer not null default 0,
  created_by uuid not null
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (is_done = (completed_at is not null)),
  check (
    not is_done
    or completed_by is not null
  )
);

create unique index hr_onboarding_items_employee_label_uidx
  on public.hr_onboarding_items (employee_id, lower(label));
create index hr_onboarding_items_employee_idx
  on public.hr_onboarding_items (employee_id, sort_order);
create index hr_onboarding_items_pending_idx
  on public.hr_onboarding_items (employee_id)
  where not is_done;

create table public.hr_performance_reviews (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null
    references public.profiles (id) on delete restrict,
  reviewer_id uuid not null
    references public.profiles (id) on delete restrict,
  review_period text not null
    check (length(trim(review_period)) between 1 and 120),
  rating smallint
    check (rating is null or rating between 1 and 5),
  goals text
    check (goals is null or length(goals) <= 8000),
  strengths text
    check (strengths is null or length(strengths) <= 8000),
  improvements text
    check (improvements is null or length(improvements) <= 8000),
  status text not null default 'draft'
    check (status in ('draft', 'submitted', 'acknowledged')),
  submitted_at timestamptz,
  acknowledged_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, review_period, reviewer_id),
  check (
    status <> 'submitted'
    or (submitted_at is not null and rating is not null)
  ),
  check (
    status <> 'acknowledged'
    or (submitted_at is not null and acknowledged_at is not null)
  )
);

create index hr_performance_reviews_employee_idx
  on public.hr_performance_reviews (employee_id, review_period desc);
create index hr_performance_reviews_reviewer_idx
  on public.hr_performance_reviews (reviewer_id);

create function public.ensure_hr_lifecycle_employee_is_staff()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_role public.app_role;
  target_status public.profile_status;
  target_id uuid;
begin
  target_id := coalesce(
    nullif(to_jsonb(new) ->> 'employee_id', '')::uuid,
    nullif(to_jsonb(new) ->> 'hiring_manager_id', '')::uuid
  );

  if target_id is null then
    return new;
  end if;

  select profile.role, profile.status
  into target_role, target_status
  from public.profiles as profile
  where profile.id = target_id;

  if not found
    or target_role not in (
      'super_admin'::public.app_role,
      'admin'::public.app_role,
      'manager'::public.app_role,
      'employee'::public.app_role,
      'accountant'::public.app_role
    )
    or target_status <> 'active'::public.profile_status then
    raise exception 'HR lifecycle records can only target active staff profiles';
  end if;

  return new;
end;
$$;

create function public.guard_hr_candidate_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.created_by := auth.uid();
    end if;
    if new.stage = 'hired' and new.employee_id is null then
      raise exception 'A hired candidate must be linked to an employee profile';
    end if;
    return new;
  end if;

  new.created_by := old.created_by;

  if new.employee_id is distinct from old.employee_id
    and new.stage <> 'hired' then
    raise exception 'Candidate employee link can only be set when marking as hired';
  end if;

  if new.stage is distinct from old.stage then
    if new.stage = 'hired' then
      if not public.can_manage_hr() then
        raise exception 'Only managers and admins can mark a candidate as hired';
      end if;
      if new.employee_id is null then
        raise exception 'A hired candidate must be linked to an employee profile';
      end if;
      new.stage_note := coalesce(new.stage_note, 'Marked as hired');
    elsif new.stage in ('rejected', 'withdrawn') then
      if not public.can_manage_hr() then
        raise exception 'Only managers and admins can reject or withdraw a candidate';
      end if;
      if new.stage_note is null or length(trim(new.stage_note)) = 0 then
        raise exception 'A stage note is required when rejecting or withdrawing a candidate';
      end if;
    else
      if not public.can_manage_hr() and new.created_by is distinct from auth.uid() then
        raise exception 'Only managers and admins can change candidate stages';
      end if;
    end if;
  else
    if new.employee_id is distinct from old.employee_id then
      raise exception 'Candidate employee link can only change with the stage';
    end if;
  end if;

  if old.stage in ('hired', 'rejected', 'withdrawn')
    and new.stage is distinct from old.stage then
    raise exception 'Final candidate stages cannot be changed';
  end if;

  return new;
end;
$$;

create function public.audit_hr_lifecycle_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_entity_id uuid;
begin
  if tg_op = 'DELETE' then
    v_old := jsonb_build_object(
      'status', to_jsonb(old) ->> 'status',
      'stage', to_jsonb(old) ->> 'stage',
      'is_done', to_jsonb(old) ->> 'is_done'
    );
    v_new := null;
    v_entity_id := old.id;
  elsif tg_op = 'INSERT' then
    v_old := null;
    v_new := jsonb_build_object(
      'status', to_jsonb(new) ->> 'status',
      'stage', to_jsonb(new) ->> 'stage',
      'is_done', to_jsonb(new) ->> 'is_done'
    );
    v_entity_id := new.id;
  else
    v_old := jsonb_build_object(
      'status', to_jsonb(old) ->> 'status',
      'stage', to_jsonb(old) ->> 'stage',
      'is_done', to_jsonb(old) ->> 'is_done'
    );
    v_new := jsonb_build_object(
      'status', to_jsonb(new) ->> 'status',
      'stage', to_jsonb(new) ->> 'stage',
      'is_done', to_jsonb(new) ->> 'is_done'
    );
    v_entity_id := new.id;
  end if;

  insert into public.audit_logs (
    actor_id, action, entity_type, entity_id, old_data, new_data
  )
  values (
    auth.uid(),
    'hr.lifecycle.' || lower(tg_table_name),
    lower(tg_table_name),
    v_entity_id,
    v_old,
    v_new
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create function public.guard_hr_performance_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      if new.reviewer_id is distinct from auth.uid()
        and not public.can_manage_hr() then
        raise exception 'Only managers and admins can create reviews for other reviewers';
      end if;
      if new.employee_id = auth.uid() then
        raise exception 'You cannot create a performance review for yourself';
      end if;
    end if;
    return new;
  end if;

  new.reviewer_id := old.reviewer_id;
  new.employee_id := old.employee_id;
  new.review_period := old.review_period;

  if new.employee_id = auth.uid()
    and new.reviewer_id is distinct from auth.uid()
    and not public.can_manage_hr()
    and (
      new.status is distinct from 'acknowledged'
      or new.rating is distinct from old.rating
      or new.goals is distinct from old.goals
      or new.strengths is distinct from old.strengths
      or new.improvements is distinct from old.improvements
    ) then
    raise exception 'Employees can only acknowledge their own reviews';
  end if;

  if new.status is distinct from old.status then
    if new.status = 'submitted' then
      if new.reviewer_id is distinct from auth.uid()
        and not public.can_manage_hr() then
        raise exception 'Only the reviewer or an admin can submit a review';
      end if;
      if new.rating is null then
        raise exception 'A rating is required to submit a review';
      end if;
      new.submitted_at := now();
    elsif new.status = 'acknowledged' then
      if new.employee_id is distinct from auth.uid()
        and not public.can_manage_hr() then
        raise exception 'Only the employee or an admin can acknowledge a review';
      end if;
      if old.status <> 'submitted' then
        raise exception 'Only submitted reviews can be acknowledged';
      end if;
      new.acknowledged_at := now();
    elsif new.status = 'draft' then
      if old.status <> 'draft'
        and new.reviewer_id is distinct from auth.uid()
        and not public.can_manage_hr() then
        raise exception 'Only the reviewer or an admin can reopen a review';
      end if;
      new.submitted_at := null;
      new.acknowledged_at := null;
    end if;
  end if;

  return new;
end;
$$;

create function public.guard_hr_onboarding_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.created_by := auth.uid();
    end if;
    if new.is_done then
      new.completed_by := coalesce(new.completed_by, auth.uid());
      new.completed_at := coalesce(new.completed_at, now());
    end if;
    return new;
  end if;

  new.created_by := old.created_by;
  new.employee_id := old.employee_id;

  if new.is_done is distinct from old.is_done then
    if new.is_done then
      new.completed_by := auth.uid();
      new.completed_at := now();
    else
      new.completed_by := null;
      new.completed_at := null;
    end if;
  else
    new.completed_by := old.completed_by;
    new.completed_at := old.completed_at;
  end if;

  return new;
end;
$$;

create function public.hr_start_onboarding(target_employee_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  template record;
  inserted_count integer := 0;
  per_insert integer;
begin
  if not public.is_staff()
    or (target_employee_id is distinct from auth.uid()
      and not public.can_manage_hr()) then
    raise exception 'Only HR managers can start onboarding for other employees';
  end if;

  for template in
    select *
    from (values
      ('Sign employment contract', 'hr', true, 1),
      ('Set up email and system accounts', 'it', true, 2),
      ('Issue laptop and access badge', 'it', true, 3),
      ('Complete tax and bank details form', 'finance', true, 4),
      ('Upload identification documents', 'compliance', true, 5),
      ('Read employee handbook', 'hr', true, 6),
      ('Meet direct manager and team', 'general', false, 7),
      ('Complete security awareness training', 'compliance', true, 8)
    ) as t(label, category, is_required, sort_order)
  loop
    insert into public.hr_onboarding_items (
      employee_id, label, category, is_required, sort_order, created_by
    )
    values (
      target_employee_id,
      template.label,
      template.category,
      template.is_required,
      template.sort_order,
      auth.uid()
    )
    on conflict do nothing;
    get diagnostics per_insert = row_count;
    inserted_count := inserted_count + per_insert;
  end loop;

  return inserted_count;
end;
$$;

create function public.stamp_hr_lifecycle_creator()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.created_by := auth.uid();
    end if;
    return new;
  end if;

  if new.created_by is distinct from old.created_by then
    raise exception 'HR lifecycle creator is immutable';
  end if;

  return new;
end;
$$;

create trigger hr_job_openings_creator_guard
before insert or update on public.hr_job_openings
for each row
execute function public.stamp_hr_lifecycle_creator();

create trigger hr_job_openings_employee_guard
before insert or update of hiring_manager_id on public.hr_job_openings
for each row
execute function public.ensure_hr_lifecycle_employee_is_staff();

create trigger hr_candidates_employee_guard
before insert or update of employee_id on public.hr_candidates
for each row
execute function public.ensure_hr_lifecycle_employee_is_staff();

create trigger hr_onboarding_items_employee_guard
before insert or update of employee_id on public.hr_onboarding_items
for each row
execute function public.ensure_hr_lifecycle_employee_is_staff();

create trigger hr_performance_reviews_employee_guard
before insert or update of employee_id on public.hr_performance_reviews
for each row
execute function public.ensure_hr_lifecycle_employee_is_staff();

create trigger hr_candidates_change_guard
before insert or update on public.hr_candidates
for each row
execute function public.guard_hr_candidate_change();

create trigger hr_onboarding_items_change_guard
before insert or update on public.hr_onboarding_items
for each row
execute function public.guard_hr_onboarding_change();

create trigger hr_performance_reviews_change_guard
before insert or update on public.hr_performance_reviews
for each row
execute function public.guard_hr_performance_review();

create trigger hr_job_openings_set_updated_at
before update on public.hr_job_openings
for each row
execute function public.set_updated_at();
create trigger hr_candidates_set_updated_at
before update on public.hr_candidates
for each row
execute function public.set_updated_at();
create trigger hr_onboarding_items_set_updated_at
before update on public.hr_onboarding_items
for each row
execute function public.set_updated_at();
create trigger hr_performance_reviews_set_updated_at
before update on public.hr_performance_reviews
for each row
execute function public.set_updated_at();

create trigger hr_job_openings_audit
before insert or update or delete on public.hr_job_openings
for each row
execute function public.audit_hr_lifecycle_change();
create trigger hr_candidates_audit
before insert or update or delete on public.hr_candidates
for each row
execute function public.audit_hr_lifecycle_change();
create trigger hr_onboarding_items_audit
before insert or update or delete on public.hr_onboarding_items
for each row
execute function public.audit_hr_lifecycle_change();
create trigger hr_performance_reviews_audit
before insert or update or delete on public.hr_performance_reviews
for each row
execute function public.audit_hr_lifecycle_change();

alter table public.hr_job_openings enable row level security;
alter table public.hr_candidates enable row level security;
alter table public.hr_onboarding_items enable row level security;
alter table public.hr_performance_reviews enable row level security;

revoke all on table
  public.hr_job_openings,
  public.hr_candidates,
  public.hr_onboarding_items,
  public.hr_performance_reviews
  from public, anon, authenticated, service_role;

grant select, insert, update, delete on table
  public.hr_job_openings,
  public.hr_candidates,
  public.hr_onboarding_items,
  public.hr_performance_reviews
  to authenticated;

grant all on table
  public.hr_job_openings,
  public.hr_candidates,
  public.hr_onboarding_items,
  public.hr_performance_reviews
  to service_role;

create policy hr_job_openings_select_staff
  on public.hr_job_openings for select to authenticated
  using ((select public.is_staff()));

create policy hr_job_openings_insert_hr
  on public.hr_job_openings for insert to authenticated
  with check ((select public.can_manage_hr()));

create policy hr_job_openings_update_hr
  on public.hr_job_openings for update to authenticated
  using ((select public.can_manage_hr()))
  with check ((select public.can_manage_hr()));

create policy hr_job_openings_delete_hr
  on public.hr_job_openings for delete to authenticated
  using ((select public.can_manage_hr()));

create policy hr_candidates_select_staff
  on public.hr_candidates for select to authenticated
  using ((select public.is_staff()));

create policy hr_candidates_insert_hr
  on public.hr_candidates for insert to authenticated
  with check ((select public.can_manage_hr()));

create policy hr_candidates_update_hr
  on public.hr_candidates for update to authenticated
  using ((select public.can_manage_hr()))
  with check ((select public.can_manage_hr()));

create policy hr_candidates_delete_hr
  on public.hr_candidates for delete to authenticated
  using ((select public.can_manage_hr()));

create policy hr_onboarding_items_select_own_or_hr
  on public.hr_onboarding_items for select to authenticated
  using (
    (select public.is_staff())
    and (employee_id = (select auth.uid()) or (select public.can_manage_hr()))
  );

create policy hr_onboarding_items_insert_hr
  on public.hr_onboarding_items for insert to authenticated
  with check (
    (select public.is_staff())
    and (created_by = (select auth.uid()))
    and (
      employee_id = (select auth.uid())
      or (select public.can_manage_hr())
    )
  );

create policy hr_onboarding_items_update_own_or_hr
  on public.hr_onboarding_items for update to authenticated
  using (
    (select public.is_staff())
    and (employee_id = (select auth.uid()) or (select public.can_manage_hr()))
  )
  with check (
    (select public.is_staff())
    and (employee_id = (select auth.uid()) or (select public.can_manage_hr()))
  );

create policy hr_onboarding_items_delete_hr
  on public.hr_onboarding_items for delete to authenticated
  using ((select public.can_manage_hr()));

create policy hr_performance_reviews_select_own_or_hr
  on public.hr_performance_reviews for select to authenticated
  using (
    (select public.is_staff())
    and (employee_id = (select auth.uid()) or (select public.can_manage_hr()))
  );

create policy hr_performance_reviews_insert_reviewer_or_hr
  on public.hr_performance_reviews for insert to authenticated
  with check (
    (select public.is_staff())
    and (reviewer_id = (select auth.uid()) or (select public.can_manage_hr()))
  );

create policy hr_performance_reviews_update_reviewer_or_hr
  on public.hr_performance_reviews for update to authenticated
  using (
    (select public.is_staff())
    and (
      reviewer_id = (select auth.uid())
      or employee_id = (select auth.uid())
      or (select public.can_manage_hr())
    )
  )
  with check (
    (select public.is_staff())
    and (
      reviewer_id = (select auth.uid())
      or employee_id = (select auth.uid())
      or (select public.can_manage_hr())
    )
  );

create policy hr_performance_reviews_delete_hr
  on public.hr_performance_reviews for delete to authenticated
  using ((select public.is_admin()));

revoke all on function public.ensure_hr_lifecycle_employee_is_staff()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_hr_candidate_change()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_hr_performance_review()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_hr_onboarding_change()
  from public, anon, authenticated, service_role;
revoke all on function public.hr_start_onboarding(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.stamp_hr_lifecycle_creator()
  from public, anon, authenticated, service_role;
revoke all on function public.audit_hr_lifecycle_change()
  from public, anon, authenticated, service_role;
grant execute on function public.hr_start_onboarding(uuid) to authenticated;

commit;
