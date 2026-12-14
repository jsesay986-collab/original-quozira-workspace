begin;

do $guard$
begin
  if coalesce(current_setting('purchasing.local_only_test', true), '') <> 'on' then
    raise exception 'This rollback-only purchasing test is restricted to the local PGlite runner.';
  end if;
end;
$guard$;

create temporary table purchasing_test_results (
  test_name text primary key,
  passed boolean not null
);

grant select, insert on purchasing_test_results to authenticated;

insert into auth.users (id, email) values
  ('80000000-0000-0000-0000-000000000001', 'purchasing-manager@example.test'),
  ('80000000-0000-0000-0000-000000000002', 'purchasing-employee@example.test'),
  ('80000000-0000-0000-0000-000000000003', 'purchasing-other@example.test'),
  ('80000000-0000-0000-0000-000000000004', 'purchasing-client@example.test'),
  ('80000000-0000-0000-0000-000000000005', 'purchasing-accountant@example.test'),
  ('80000000-0000-0000-0000-000000000006', 'purchasing-super@example.test');

insert into public.profiles (id, email, role, status) values
  ('80000000-0000-0000-0000-000000000001', 'purchasing-manager@example.test', 'manager', 'active'),
  ('80000000-0000-0000-0000-000000000002', 'purchasing-employee@example.test', 'employee', 'active'),
  ('80000000-0000-0000-0000-000000000003', 'purchasing-other@example.test', 'employee', 'active'),
  ('80000000-0000-0000-0000-000000000004', 'purchasing-client@example.test', 'client', 'active'),
  ('80000000-0000-0000-0000-000000000006', 'purchasing-super@example.test', 'super_admin', 'active');

-- The accountant-role guard requires an AAL2 super admin JWT to create accountants.
select set_config('request.jwt.claim.sub', '80000000-0000-0000-0000-000000000006', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"80000000-0000-0000-0000-000000000006"}', false);

insert into public.profiles (id, email, role, status) values
  ('80000000-0000-0000-0000-000000000005', 'purchasing-accountant@example.test', 'accountant', 'active');

-- Manager creates a supplier.
select set_config('request.jwt.claim.sub', '80000000-0000-0000-0000-000000000001', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"80000000-0000-0000-0000-000000000001"}', false);
set role authenticated;

insert into public.suppliers (name, email, currency, payment_terms)
values ('Acme Supplies Ltd', 'sales@acme.example', 'USD', 'Net 30');

insert into purchasing_test_results (test_name, passed)
select
  'Manager can create a supplier',
  exists (
    select 1 from public.suppliers
    where name = 'Acme Supplies Ltd'
      and created_by = '80000000-0000-0000-0000-000000000001'
  );

-- Employee cannot create a supplier.
reset role;
select set_config('request.jwt.claim.sub', '80000000-0000-0000-0000-000000000002', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"80000000-0000-0000-0000-000000000002"}', false);
set role authenticated;

do $$
begin
  begin
    insert into public.suppliers (name)
    values ('Blocked Supplier');
    insert into purchasing_test_results (test_name, passed)
    values ('Employee cannot create a supplier', false);
  exception when others then
    insert into purchasing_test_results (test_name, passed)
    values ('Employee cannot create a supplier', true);
  end;
end;
$$;

-- Employee creates a purchase request as draft.
insert into public.purchase_requests (
  request_number, requester_id, description, estimated_cost, currency,
  business_reason, urgency
) values (
  public.next_purchase_request_number(),
  '80000000-0000-0000-0000-000000000002',
  'Ergonomic chair for home office',
  250.00,
  'USD',
  'Medical accommodation for remote work',
  'normal'
);

insert into purchasing_test_results (test_name, passed)
select
  'Employee can create a draft purchase request with sequence number',
  exists (
    select 1 from public.purchase_requests
    where requester_id = '80000000-0000-0000-0000-000000000002'
      and status = 'draft'
      and request_number like 'PR-%'
      and created_by = '80000000-0000-0000-0000-000000000002'
  );

-- Employee cannot self-approve on insert.
do $$
begin
  begin
    insert into public.purchase_requests (
      request_number, requester_id, description, business_reason, status
    ) values (
      'PR-SELF-APPROVE',
      '80000000-0000-0000-0000-000000000002',
      'Laptop',
      'Work equipment',
      'approved'
    );
    insert into purchasing_test_results (test_name, passed)
    values ('Employee cannot create an approved purchase request', false);
  exception when others then
    insert into purchasing_test_results (test_name, passed)
    values ('Employee cannot create an approved purchase request', true);
  end;
end;
$$;

-- Employee submits their own draft.
update public.purchase_requests
set status = 'submitted'
where requester_id = '80000000-0000-0000-0000-000000000002'
  and status = 'draft';

insert into purchasing_test_results (test_name, passed)
select
  'Employee can submit their own draft request',
  exists (
    select 1 from public.purchase_requests
    where requester_id = '80000000-0000-0000-0000-000000000002'
      and status = 'submitted'
  );

-- Employee cannot approve a submitted request (RLS hides non-draft rows).
update public.purchase_requests
set status = 'approved'
where requester_id = '80000000-0000-0000-0000-000000000002'
  and status = 'submitted';

insert into purchasing_test_results (test_name, passed)
select
  'Employee cannot approve a purchase request',
  exists (
    select 1 from public.purchase_requests
    where requester_id = '80000000-0000-0000-0000-000000000002'
      and status = 'submitted'
  );

-- Manager approves the request; decided_by is stamped.
reset role;
select set_config('request.jwt.claim.sub', '80000000-0000-0000-0000-000000000001', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"80000000-0000-0000-0000-000000000001"}', false);
set role authenticated;

update public.purchase_requests
set status = 'approved'
where requester_id = '80000000-0000-0000-0000-000000000002'
  and status = 'submitted';

insert into purchasing_test_results (test_name, passed)
select
  'Manager approval stamps the decision',
  exists (
    select 1 from public.purchase_requests
    where requester_id = '80000000-0000-0000-0000-000000000002'
      and status = 'approved'
      and decided_by = '80000000-0000-0000-0000-000000000001'
      and decided_at is not null
  );

-- Manager creates and approves a supplier bill.
insert into public.supplier_bills (
  supplier_id, bill_reference, purchase_request_id, amount, currency,
  issue_date, due_date
)
select
  s.id,
  'ACME-INV-1001',
  pr.id,
  250.00,
  'USD',
  '2026-02-01',
  '2026-03-01'
from public.suppliers s
cross join public.purchase_requests pr
where s.name = 'Acme Supplies Ltd'
  and pr.requester_id = '80000000-0000-0000-0000-000000000002'
  and pr.status = 'approved';

update public.supplier_bills
set status = 'approved'
where bill_reference = 'ACME-INV-1001';

insert into purchasing_test_results (test_name, passed)
select
  'Bill approval stamps approver and request is linked',
  exists (
    select 1 from public.supplier_bills
    where bill_reference = 'ACME-INV-1001'
      and status = 'approved'
      and approved_by = '80000000-0000-0000-0000-000000000001'
      and purchase_request_id is not null
  );

-- Paying the bill requires the paid amount to cover the total.
do $$
begin
  begin
    update public.supplier_bills
    set status = 'paid'
    where bill_reference = 'ACME-INV-1001';
    insert into purchasing_test_results (test_name, passed)
    values ('Bill cannot be marked paid without payment', false);
  exception when others then
    insert into purchasing_test_results (test_name, passed)
    values ('Bill cannot be marked paid without payment', true);
  end;
end;
$$;

insert into public.supplier_payments (
  supplier_id, bill_id, amount, currency, paid_on, method, recorded_by
)
select
  s.id,
  b.id,
  250.00,
  'USD',
  '2026-02-10',
  'bank_transfer',
  '80000000-0000-0000-0000-000000000001'
from public.suppliers s
join public.supplier_bills b on b.supplier_id = s.id
where s.name = 'Acme Supplies Ltd'
  and b.bill_reference = 'ACME-INV-1001';

update public.supplier_bills
set amount_paid = 250.00, status = 'paid'
where bill_reference = 'ACME-INV-1001';

insert into purchasing_test_results (test_name, passed)
select
  'Supplier payment records and bill closes as paid',
  exists (
    select 1 from public.supplier_payments sp
    join public.supplier_bills b on b.id = sp.bill_id
    where b.bill_reference = 'ACME-INV-1001'
      and sp.amount = 250.00
      and sp.recorded_by = '80000000-0000-0000-0000-000000000001'
      and b.status = 'paid'
  );

-- Employee cannot record a supplier payment.
reset role;
select set_config('request.jwt.claim.sub', '80000000-0000-0000-0000-000000000002', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"80000000-0000-0000-0000-000000000002"}', false);
set role authenticated;

do $$
begin
  begin
    insert into public.supplier_payments (
      supplier_id, amount, currency, paid_on, method
    )
    select id, 10.00, 'USD', '2026-02-10', 'cash'
    from public.suppliers where name = 'Acme Supplies Ltd';
    insert into purchasing_test_results (test_name, passed)
    values ('Employee cannot record a supplier payment', false);
  exception when others then
    insert into purchasing_test_results (test_name, passed)
    values ('Employee cannot record a supplier payment', true);
  end;
end;
$$;

-- Accountant can write and read supplier bank details.
reset role;
select set_config('request.jwt.claim.sub', '80000000-0000-0000-0000-000000000005', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"80000000-0000-0000-0000-000000000005"}', false);
set role authenticated;

insert into public.supplier_payment_details (supplier_id, bank_name, account_number)
select id, 'Test Bank', '000-123'
from public.suppliers where name = 'Acme Supplies Ltd';

insert into purchasing_test_results (test_name, passed)
select
  'Finance user can read supplier payment details',
  exists (
    select 1 from public.supplier_payment_details d
    join public.suppliers s on s.id = d.supplier_id
    where s.name = 'Acme Supplies Ltd'
      and d.account_number = '000-123'
  );

-- Employee cannot see supplier bank details.
reset role;
select set_config('request.jwt.claim.sub', '80000000-0000-0000-0000-000000000002', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"80000000-0000-0000-0000-000000000002"}', false);
set role authenticated;

insert into purchasing_test_results (test_name, passed)
select
  'Employee cannot read supplier payment details',
  not exists (
    select 1 from public.supplier_payment_details
    where supplier_id = (
      select id from public.suppliers where name = 'Acme Supplies Ltd'
    )
  );

-- Client cannot see suppliers at all.
reset role;
select set_config('request.jwt.claim.sub', '80000000-0000-0000-0000-000000000004', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"80000000-0000-0000-0000-000000000004"}', false);
set role authenticated;

insert into purchasing_test_results (test_name, passed)
select
  'Client cannot read suppliers',
  not exists (select 1 from public.suppliers);

reset role;

select test_name, passed
from purchasing_test_results
order by test_name;

rollback;
