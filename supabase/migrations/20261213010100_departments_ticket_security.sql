begin;

do $preflight$
begin
  if to_regclass('public.departments') is null
    or to_regclass('public.department_members') is null
    or not exists (
      select 1 from pg_catalog.pg_attribute
      where attrelid = 'public.tickets'::regclass
        and attname = 'department_id'
        and not attisdropped
    ) then
    raise exception 'Preflight failed: apply departments routing migration first.';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_policy
    where polrelid = 'public.tickets'::regclass
      and polname = 'tickets_select_department_scoped'
  ) then
    raise exception 'Preflight failed: departmental ticket policies already exist.';
  end if;
end;
$preflight$;

grant update (
  department_id,
  escalated_to_department_id,
  privacy_request_status,
  privacy_due_at
) on table public.tickets to authenticated;

create policy tickets_select_department_scoped
  on public.tickets for select to authenticated
  using (
    (
      (select public.current_user_role()) = 'client'::public.app_role
      and exists (
        select 1
        from public.departments as department
        where department.id = tickets.department_id
          and department.audience = 'client_facing'
          and department.active
      )
      and client_id in (select public.user_client_ids())
    )
    or (
      (select public.is_staff())
      and ((select auth.jwt()) ->> 'aal') = 'aal2'
      and (select public.has_department_access(tickets.department_id))
    )
  );

create policy tickets_insert_client_department
  on public.tickets for insert to authenticated
  with check (
    (select public.current_user_role()) = 'client'::public.app_role
    and ((select auth.jwt()) ->> 'aal') = 'aal2'
    and client_id in (select public.user_client_ids())
    and created_by = (select auth.uid())
    and department_id is not null
    and exists (
      select 1
      from public.departments
      where id = department_id
        and audience = 'client_facing'
        and active
    )
  );

create policy tickets_update_department_staff
  on public.tickets for update to authenticated
  using (
    ((select auth.jwt()) ->> 'aal') = 'aal2'
    and (select public.has_department_access(tickets.department_id))
  )
  with check (
    ((select auth.jwt()) ->> 'aal') = 'aal2'
    and (select public.has_department_access(tickets.department_id))
  );

create policy ticket_comments_department_scope
  on public.ticket_comments for select to authenticated
  using (
    (
      not is_internal
      and exists (
        select 1
        from public.tickets as ticket
        join public.departments as department
          on department.id = ticket.department_id
        where ticket.id = ticket_comments.ticket_id
          and department.audience = 'client_facing'
          and ticket.client_id in (select public.user_client_ids())
          and (select public.current_user_role()) = 'client'::public.app_role
      )
    )
    or (
      ((select auth.jwt()) ->> 'aal') = 'aal2'
      and exists (
        select 1
        from public.tickets as ticket
        where ticket.id = ticket_comments.ticket_id
          and (select public.has_department_access(ticket.department_id))
      )
    )
  );

create policy ticket_comments_insert_department_staff
  on public.ticket_comments for insert to authenticated
  with check (
    ((select auth.jwt()) ->> 'aal') = 'aal2'
    and author_id = (select auth.uid())
    and exists (
      select 1
      from public.tickets as ticket
      where ticket.id = ticket_id
        and (select public.has_department_access(ticket.department_id))
    )
  );

create policy ticket_comments_insert_client_department
  on public.ticket_comments for insert to authenticated
  with check (
    (select public.current_user_role()) = 'client'::public.app_role
    and is_internal = false
    and author_id = (select auth.uid())
    and exists (
      select 1
      from public.tickets as ticket
      join public.departments as department
        on department.id = ticket.department_id
      where ticket.id = ticket_id
        and department.audience = 'client_facing'
        and department.active
        and ticket.client_id in (select public.user_client_ids())
    )
  );

commit;
