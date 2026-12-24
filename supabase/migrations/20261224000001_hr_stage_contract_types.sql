do $$
begin
  if to_regclass('public.hr_stage_contracts') is not null then
    alter table public.hr_stage_contracts
      drop constraint if exists hr_stage_contracts_contract_type_check;
    alter table public.hr_stage_contracts
      add constraint hr_stage_contracts_contract_type_check
      check (contract_type in (
        'Internship / stage',
        'Permanent / CDI',
        'Fixed-term / CDD',
        'Probation / trial',
        'Consultancy / service',
        'Part-time',
        'Temporary / casual'
      ));
  end;
end $$;
