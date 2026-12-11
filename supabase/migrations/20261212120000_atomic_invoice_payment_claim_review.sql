begin;

do $preflight$
begin
  if to_regclass('public.invoice_payment_claims') is null
    or to_regclass('public.invoices') is null
    or to_regclass('public.payments_received') is null
    or to_regclass('public.audit_logs') is null
    or to_regprocedure('public.has_finance_access(text)') is null then
    raise exception
      'Preflight failed: invoice claims, finance tables, and finance access must exist.';
  end if;
end;
$preflight$;

create or replace function public.review_invoice_payment_claim(
  target_claim_id uuid,
  target_decision text,
  target_review_note text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  claim_row public.invoice_payment_claims%rowtype;
  invoice_row public.invoices%rowtype;
  next_amount_paid numeric(12, 2);
  next_balance_due numeric(12, 2);
  next_status text;
begin
  if actor_id is null or not public.has_finance_access('full') then
    raise exception 'Full finance access is required to review payment claims';
  end if;
  if target_decision is null
    or target_decision not in ('approved', 'rejected') then
    raise exception 'Choose a valid payment claim decision';
  end if;
  if target_review_note is not null and length(target_review_note) > 5000 then
    raise exception 'Review notes must be 5,000 characters or fewer';
  end if;

  select *
    into claim_row
    from public.invoice_payment_claims
   where id = target_claim_id;
  if not found then
    return 'not_found';
  end if;

  if target_decision = 'approved' then
    select *
      into invoice_row
      from public.invoices
     where id = claim_row.invoice_id
     for update;
    if not found then
      return 'invoice_not_found';
    end if;
  end if;

  select *
    into claim_row
    from public.invoice_payment_claims
   where id = target_claim_id
   for update;
  if not found then
    return 'not_found';
  end if;
  if claim_row.status <> 'pending' then
    return 'already_reviewed';
  end if;
  if target_decision = 'approved'
    and claim_row.invoice_id is distinct from invoice_row.id then
    return 'claim_changed';
  end if;

  if target_decision = 'rejected' then
    update public.invoice_payment_claims
       set status = 'rejected',
           reviewed_by = actor_id,
           reviewed_at = now(),
           review_note = nullif(trim(target_review_note), '')
     where id = claim_row.id;
  else
    if invoice_row.status not in ('sent', 'partial')
      or invoice_row.balance_due <= 0 then
      return 'invoice_not_payable';
    end if;
    if claim_row.client_id is distinct from invoice_row.client_id then
      return 'invoice_client_mismatch';
    end if;
    if claim_row.currency <> invoice_row.currency then
      return 'currency_mismatch';
    end if;
    if claim_row.amount > invoice_row.balance_due then
      return 'amount_exceeds_balance';
    end if;

    next_amount_paid := invoice_row.amount_paid + claim_row.amount;
    next_balance_due := greatest(0, invoice_row.total - next_amount_paid);
    next_status := case when next_balance_due = 0 then 'paid' else 'partial' end;

    insert into public.payments_received (
      received_on,
      client_id,
      amount,
      currency,
      method,
      reference,
      note,
      invoice_reference,
      status,
      created_by,
      updated_by
    ) values (
      current_date,
      claim_row.client_id,
      claim_row.amount,
      claim_row.currency,
      claim_row.payment_method,
      claim_row.transaction_reference,
      nullif(trim(target_review_note), ''),
      invoice_row.invoice_number,
      'active',
      actor_id,
      actor_id
    );

    update public.invoices
       set amount_paid = next_amount_paid,
           balance_due = next_balance_due,
           status = next_status,
           updated_by = actor_id
     where id = invoice_row.id;

    update public.invoice_payment_claims
       set status = 'approved',
           reviewed_by = actor_id,
           reviewed_at = now(),
           review_note = nullif(trim(target_review_note), '')
     where id = claim_row.id;
  end if;

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    old_data,
    new_data
  ) values (
    actor_id,
    'finance.invoice_payment_claim_' || target_decision,
    'invoice_payment_claim',
    claim_row.id,
    jsonb_build_object('status', 'pending'),
    jsonb_build_object(
      'invoice_id', claim_row.invoice_id,
      'amount', claim_row.amount,
      'decision', target_decision
    )
  );

  return target_decision;
end;
$$;

revoke all on function public.review_invoice_payment_claim(uuid, text, text)
  from public, anon, service_role;
grant execute on function public.review_invoice_payment_claim(uuid, text, text)
  to authenticated;

commit;
