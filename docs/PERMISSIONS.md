# Quozira Workspace Permissions

This document describes the checked-in access boundaries and finance model. The latest local hardening migrations are not applied to hosted Supabase; verify hosted migration state before deployment or enabling affected features. Database policies and server checks enforce access; hiding interface controls is not sufficient.

| Area | `super_admin` | `admin` | `manager` | `employee` | `accountant` | `client` |
|---|---|---|---|---|---|---|
| Workspace administration | Full access | Manage workspace, but cannot manage super admins | No access | No access | No access | No access |
| Super administrator accounts | Manage | No access | No access | No access | No access | No access |
| Staff accounts and roles | Full access | Manage staff, but cannot grant or manage super-admin privileges | No access | No access | No access | No access |
| Client companies and users | Full access | Full access | Assigned clients only | Assigned clients only | No access by accountant role | Active clients: own company and membership only; invited/suspended clients: no rows |
| Services and subscriptions | Full access | Full access | Assigned clients only, subject to granted permissions | No management access | No access by accountant role | View own subscriptions |
| Projects and tasks | Full access | Full access | Assigned clients/projects | Assigned clients/projects and assigned tasks | No access by accountant role | Own projects; only client-visible tasks |
| Work requests | Full access | Full access | Assigned clients | Assigned work only when assigned | No access by accountant role | Submit and view own company's requests |
| Conversations and tickets | Full access | Full access | Assigned conversations and tickets | Assigned conversations and tickets | No access by accountant role | Own company's conversations and tickets |
| Internal notes | Full access | Full access | Assigned records | Assigned records | No access by accountant role | No access |
| Time entries | Full access | Full access | Assigned clients/projects | Create and view permitted assigned work entries | No access by accountant role | View own company's aggregate usage only |
| Company finance records (payments, expenses, categories, receipts, totals) | Full access, always AAL2 | Only with explicit finance grant; AAL2 | Only with explicit finance grant; AAL2 | Only with explicit finance grant; AAL2 | `full` grant provisioned with role by default; owner may change/revoke; AAL2 | No access |
| Finance permission grants | Manage and audit grants/revokes/level changes; AAL2 | No access | No access | No access | No access | No access |
| Finance CSV export | Full access; AAL2 | Only with explicit `full` finance grant; AAL2 | Only with explicit `full` finance grant; AAL2 | Only with explicit `full` finance grant; AAL2 | Only with `full` finance access; AAL2 | No access |
| Documents | Full access | Full access | Assigned records | Assigned records | No access by accountant role | Own-company documents marked `client_visible` only |
| Notifications | Own notifications | Own notifications | Own notifications | Own notifications | Own notifications | Own notifications |
| Audit logs | Read-only; full authorized access | Read-only for ordinary events; finance events require explicit finance access and AAL2 | No access | No access | Finance events only with finance access and AAL2; no general audit access by role | No access |

## Finance permission model

- Finance access is a separate per-user permission, not an automatic consequence of `admin`, `manager` or `employee` role. Levels are `view` and `full`; `full` includes recording, editing, voiding with a reason and CSV export.
- The Super Administrator always has implicit full finance access. The owner alone can grant, revoke or change another staff member's finance level; each action is audit-logged. Administrators do not receive finance access automatically.
- Assigning the accountant role provisions a separate `full` finance grant by default. The owner may change it to `view` or revoke it. An accountant role grants no general admin, client-management, project or staff-record access.
- Every finance screen, table query, write, void, export, receipt operation and finance permission action requires an active profile and AAL2. A session at AAL1 must receive no finance rows.
- Finance table and receipt-metadata policies use the fixed-search-path `has_finance_access(required_level)` helper. Receipt object Storage policies deny direct `anon` and `authenticated` access for every operation; server routes check the caller's AAL2 finance permission before using the Storage API.
- A view-only user can use the authorized view interface but cannot use the application's export route or protected export-data function. No application can prevent an authorized viewer from manually copying information rendered on screen; the access promise is that the Workspace does not provide the export capability to view-only users.
- Finance audit entries must not expose amounts, notes, receipt paths or record contents to users without finance access. Log every receipt upload/replacement/download request and export with actor/time; export events include date range, record types and whether voided rows were included. A download route must commit the audit event before issuing a signed URL and must fail closed if logging fails.
- Invoice payment-claim approval/rejection runs through an atomic RPC that locks the claim and invoice, validates client, currency, payable balance and pending status, and writes the payment, invoice update and audit event in one transaction. Re-reviewing a decided claim cannot create another payment.
- The existing `audit_logs_select_admin` policy must be revised or finance events stored behind a separate finance-audit policy so that an administrator without finance access cannot read finance audit events. Ordinary admin audit-log access does not imply finance access.
- Do not hard-delete finance rows or used categories. Voided records remain available to finance users and are excluded from dashboard totals. CSV exports exclude voided rows by default, with an optional include-voided control; every row includes record ID and status, and included voided rows include reason, voided by/at and `counts_in_totals`. Apply formula-injection protection to all text fields. Category removal means deactivation, not deletion.
- Receipts: one current file per expense, PDF/JPEG/PNG only, maximum 5 MB enforced by Storage settings and server validation. Check magic bytes, reject empty/mismatched content, sanitize names, retain replaced file versions and never render inline. No logged-in user's session can directly access the receipt bucket. Server-only routes use the caller's session for finance authorization and audit, then use the service-role Storage client only to upload or create signed URLs lasting at most 60 seconds. Never use service role for finance table records.
- Money uses positive `numeric(12,2)` amounts and USD by default. Dashboard totals are separated by currency with no invented exchange rate. Clients never see company finance data.

## Accountant role integration

- The `accountant` role is a separate finance role, not an administrator or general staff role. Finance access requires an active profile and AAL2; the role's finance grant can be changed or revoked by the Super Administrator.
- `public.user_client_ids()` and `public.is_assigned_to_client(uuid)` remain scoped to clients and assigned managers/employees. Accountants receive no unrelated client, project, staff-record or admin access.
- Finance client lookups return only the fields needed for finance workflows; finance policies and actions use the finance-access checks. Audit payloads are redacted and private downloads are logged before signed URLs are created.

## Enforcement notes

- Roles must be read from protected database records, never from user-editable metadata.
- `super_admin` and `admin` database access requires Supabase Authenticator Assurance Level 2 (AAL2), established with verified MFA; password-only sessions do not satisfy administrator policies.
- A client user is scoped to the client company or companies linked to that user in `client_users`; the client profile must be active.
- Invited and suspended clients cannot read rows from `clients`, `client_users`, `client_staff_details`, or `staff_assignments`. Invitation acceptance verifies the authenticated user's email, requires a confirmed email and a successfully set password, then activates only that user's invited profile server-side.
- Phase 3 client RLS grants active clients access only to their own `clients` row and own `client_users` membership row. Client access to `client_staff_details` and `staff_assignments` is denied. Client users cannot write to Phase 3 company or membership tables directly.
- Active clients read only their own subscriptions, client-visible projects and tasks, and work requests; invited/suspended clients read none. Hourly rates are not selectable by clients or employees; only AAL2 administrators can read rate cards. Clients receive monthly usage aggregates, never raw time-entry rows.
- Phase 4 schema/RLS and catalogue-visibility SQL were applied to the configured hosted Supabase project on 2026-12-09 after owner approval. Structural checks passed; authenticated staff/client workflows remain unverified. Do not rerun the non-idempotent base migration; reconcile the missing CLI migration ledger before any future `db push`.
- Phase 4 employee access is limited to projects for assigned clients, tasks assigned to the employee, and time entries they create for their assigned work. The time-entry action derives the employee ID from the authenticated profile, accepts only active subscriptions for an assigned client, and does not query hourly rates. Managers may manage work for assigned clients/projects. A revoked assignment invalidates project membership access.
- Client work requests are created by the authenticated client for its own company. Clients cannot change staff-controlled status or conversion fields. Authenticated users can update only request status directly; project links are set by an administrator/assigned-manager-only atomic RPC. Converted requests cannot be moved to another status, and requests cannot be reassigned to a different company or submitter.
- A manager or employee's access is limited to explicit assignments.
- Client access to tasks, documents, ticket comments and other records is further limited by client-visible settings and ownership.
- Audit logs are append-only. No application role may update or delete existing audit-log records.
- `admin` cannot create, edit, suspend, demote or remove a `super_admin`. The last `super_admin` cannot be removed.
- The Phase 2 `/admin` shell requires an active staff profile; administrator metrics, workspace settings and audit logs require `admin` or `super_admin` plus AAL2. Managers and employees receive only the staff landing message until their assigned-work modules are implemented.
- Phase 3 `/admin/clients` is available to staff, but company creation/editing and client-user invitations, resends, cancellations and suspensions require an administrator profile plus AAL2. Manager and employee rows are limited by the Phase 3 database assignment policies. Clients are rejected from every `/admin` route.
- The Client Portal derives company access from the authenticated user's `client_users` membership and RLS, never from a browser-provided company identifier. Clients may update only their own permitted profile fields; company details are read-only.
- Client TOTP is optional. When a client has a verified TOTP factor, login requires a successful MFA challenge. Administrator MFA remains mandatory and requires AAL2 in database policies.
- Login and password-reset actions use atomic database rate limits keyed by an HMAC. `AUTH_RATE_LIMIT_SECRET` must be a stable, strong deployment secret; forwarded-IP headers must only be trusted from a proxy that sanitizes them. Password recovery codes are exchanged only after the user submits the confirmation form.
- Client-visible documents produce in-app notifications for active client members who have enabled document updates. This does not send email; email delivery remains a separate, unimplemented workflow.
- Workspace settings are editable only by `admin` and `super_admin`; audit logs are read-only to those roles. Settings changes are recorded in the append-only audit log.
- This matrix is an initial specification. Any additional permission or exception must be approved and reflected in both the policies and this document.
