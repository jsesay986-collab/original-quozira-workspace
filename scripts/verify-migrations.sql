select table_name
from information_schema.tables
where table_schema = 'public'
  and (table_name like 'crm_%'
       or table_name in ('bank_accounts', 'bank_transactions',
                         'leave_types', 'leave_requests',
                         'approval_rules', 'approval_requests'))
order by 1;
