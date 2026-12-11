# Independent Security Review Pack

## Status

Planning and evidence index only. A professional developer or security reviewer must independently review the Workspace before launch.

## Review scope

- Next.js proxy and server-side route guards
- Supabase Auth, sessions and MFA
- RLS policies and helper functions
- role and profile boundaries
- finance access and receipt Storage
- support-ticket comments and attachments
- profile photos and client-team visibility
- audit logging and export routes
- invitations, password resets and account recovery
- backups, secrets and deployment configuration
- open branches and known pre-launch issues

## Security tables

The reviewer should confirm:

| Area | Main tables/functions | Review focus |
|---|---|---|
| Identity | `profiles`, `app_role`, role triggers | role changes, suspended/invited users, last Super Administrator |
| Client scope | `clients`, `client_users`, `client_staff_details`, `staff_assignments` | cross-client reads/writes |
| Finance | `payments_received`, `expenses`, `expense_categories`, `finance_access` | AAL2, grant boundaries, void/delete/restore |
| Phase 4 | services, subscriptions, projects, tasks, time entries, work requests | assignment and rate visibility |
| Tickets | `tickets`, `ticket_comments`, `ticket_attachments` | internal notes, client scope, private Storage |
| Documents | `documents` | client-visible/internal-only boundaries |
| Audit | `audit_logs` | append-only, finance visibility, export metadata |

Exact policies and grants must be read from the checked-in migrations and hosted database state. Do not infer exact hosted parity from local files.

## Function execute review

The independent reviewer should enumerate:

- `current_user_role`;
- `is_admin`;
- `is_staff`;
- `is_assigned_to_client`;
- `has_finance_access`;
- `change_staff_role`;
- finance export functions;
- work-request conversion;
- role and profile protection triggers.

For each function, record:

- security type;
- fixed `search_path`;
- caller grants;
- anon/service-role denial;
- AAL requirement;
- role requirement;
- known bypass or rollback concern.

## Rollback tests

The review pack must include and execute where approved:

- `phase3_client_isolation.sql`
- `phase3b_finance_permission_security.sql`
- `phase3b_finance_records_security.sql`
- `finance_soft_delete_restore_security.sql`
- `profile_access_security.sql`
- `profile_photo_position_security.sql`
- `profile_security_rollback.sql`
- `phase4_security_local.sql`

All test transactions must be rolled back or confirmed to leave zero fixtures.

## Threat model in plain language

- A staff account may try to view another client's records.
- A client may try to alter role, company or finance data.
- A stolen password may be used with and without MFA.
- An accountant may try to access general admin or unrelated client data.
- A view-only finance user may try to export or edit records.
- A former staff member may retain a browser session.
- An uploader may disguise file contents or filename.
- A public Storage link may expose private records.
- An administrator may attempt ad-hoc SQL or disable MFA.
- A backup or export copy may be lost or disclosed.

## Known open issues

- Supabase migration ledger was not reconciled.
- Phase 4 hosted workflow tests were postponed.
- Phase 5 attachment migration remains unapplied.
- Chat credentials remain unconfigured.
- Export endpoints await isolated HTTP testing.
- Staff-wide MFA and recovery are planning-only.
- Finance and profile hosted migration state must be compared exactly.
- Email sending has not passed a real test.
- No independent professional review has occurred.

## Required reviewer deliverables

1. issue severity and affected file/table;
2. reproducible test or query;
3. exact remediation;
4. rollback requirement;
5. retest result;
6. launch recommendation.

