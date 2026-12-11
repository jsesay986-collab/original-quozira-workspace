begin;

create function public.redact_audit_payload(payload jsonb)
returns jsonb
language plpgsql
immutable
security definer
set search_path = ''
as $$
declare
  result jsonb;
  item record;
begin
  if payload is null then
    return null;
  end if;

  if jsonb_typeof(payload) = 'object' then
    result := '{}'::jsonb;
    for item in select key, value from jsonb_each(payload)
    loop
      if lower(item.key) not in (
        'email',
        'recipient_email',
        'sender_email',
        'billing_email',
        'phone',
        'subject',
        'body',
        'description',
        'note',
        'review_note',
        'reason',
        'payee',
        'paid_by',
        'full_name',
        'legal_name',
        'billing_address',
        'smtp_host'
      ) then
        result := result || jsonb_build_object(
          item.key,
          public.redact_audit_payload(item.value)
        );
      end if;
    end loop;
    return result;
  end if;

  if jsonb_typeof(payload) = 'array' then
    select coalesce(jsonb_agg(public.redact_audit_payload(value) order by ordinal), '[]'::jsonb)
      into result
      from jsonb_array_elements(payload) with ordinality as entry(value, ordinal);
    return result;
  end if;

  return payload;
end;
$$;

create function public.redact_audit_log_payloads()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.old_data := public.redact_audit_payload(new.old_data);
  new.new_data := public.redact_audit_payload(new.new_data);
  return new;
end;
$$;

revoke all on function public.redact_audit_payload(jsonb)
  from public, anon, authenticated, service_role;
revoke all on function public.redact_audit_log_payloads()
  from public, anon, authenticated, service_role;

create trigger audit_logs_redact_sensitive_payloads
before insert or update of old_data, new_data on public.audit_logs
for each row execute function public.redact_audit_log_payloads();

update public.audit_logs
   set old_data = public.redact_audit_payload(old_data),
       new_data = public.redact_audit_payload(new_data)
 where old_data is not null or new_data is not null;

commit;
