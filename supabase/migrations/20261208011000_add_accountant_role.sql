-- Keep this migration isolated and committed before any later SQL or code uses the enum value.
alter type public.app_role add value if not exists 'accountant';
