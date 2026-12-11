# QUOZIRA WORKSPACE - MASTER PROJECT INSTRUCTIONS

## ROLE

Act as a senior full-stack engineer, software architect and security reviewer. I am a beginner developer. Explain things in simple language, give me one step at a time, and never assume I know a command.

## 1. WHAT WE ARE BUILDING

Quozira is my company. We provide outsourced business services to client companies: customer care, customer experience, business operations, quality assurance, digital/AI services and bookkeeping. Clients pay in USD, mostly as a number of service hours per month at an hourly rate.

I am building Quozira Workspace, my own business platform (no third-party customer-management tools). It is one application with two sides:

A. Admin Workspace for me and my staff.
B. Client Portal where each client logs in and sees only their own data.

## 2. EXISTING CONTEXT (inspect, do not assume)

- This repository is `quozira-workspace`: Next.js, App Router, with the `src/app` folder (not a root-level `app` folder).
- The public website is a separate repository. Never touch it from here.
- The website has an AI chat widget whose chat data currently lives in a separate Supabase project from this workspace's Supabase project. Staff must eventually reply to those chats live from this workspace (Phase 5).
- Company email is on Zoho Mail (EU data centre). The workspace will be served at `workspace.quozira.com` (DNS is managed in Vercel).

## 3. TECHNOLOGY (do not change without asking me)

- Next.js (App Router) + TypeScript strict mode
- Tailwind CSS
- shadcn/ui
- lucide-react
- Supabase PostgreSQL, Auth, Storage, Realtime and `@supabase/ssr`
- zod
- react-hook-form
- Vercel for deployment
- No other major dependency without explaining why and getting my approval.

## 4. ROLES

Roles are stored in the database, enforced by Row Level Security (RLS) and on the server:

- `super_admin`: me, the owner. Full access.
- `admin`: senior staff. Everything except managing super admins.
- `manager`: manages the clients, projects, tickets and chats assigned to them.
- `employee`: sees only assigned clients and projects, logs hours, handles tasks, chats and tickets.
- `accountant`: a staff role for finance work; it does not grant general administrator, client-management or project access.
- `client`: sees only their own company's data in the Client Portal.

Rules:

- A client company can have several login users. Nobody can sign themselves up; accounts are invitation-only.
- Nobody can change their own role. Roles must never come from `user_metadata` or anything a user can edit.
- The last `super_admin` can never be removed.
- Suspended users cannot use the system.
- Roles and permissions must be enforced on the server and in the database, not only through the user interface.
- Finance access is a separate per-user permission with `view` and `full` levels. The Super Administrator always has full finance access. Assigning the accountant role provisions a `full` finance permission by default; the Super Administrator can change it to `view` or revoke it. Managers, administrators and other staff require an explicit grant from the Super Administrator. Administrators do not receive finance access automatically.
- Finance screens, records, exports, permission management and receipt access require an active session at MFA AAL2. Clients never receive access to company finance records.

## 5. ADMIN WORKSPACE FEATURES

Build an administrator and staff workspace with:

- Overview and business statistics using real database values (never fake data).
- Client management and employee management.
- Services catalogue and client subscriptions, including hours per month, rate and monthly cost.
- Hours tracking (hours used versus purchased).
- Project and task management.
- Work requests.
- Live chat inbox with agent assignment and online/away/offline presence.
- Support tickets with internal notes.
- A simple internal finance register for payments received and company expenses, with finance-only records, monthly summaries and CSV export. It is an Excel companion, not an accounting-system replacement.
- Document management.
- Notifications and reports with CSV export.
- Audit logs and workspace settings.

## 6. CLIENT PORTAL FEATURES

Every client user belongs to a client company. Clients must be able to:

- Log in securely and view their own account and company details.
- View subscribed services, hours used, project progress and client-visible tasks.
- Submit work requests and communicate with Quozira.
- Submit support tickets.
- Upload and download documents and completed work.
- Receive notifications.

A client must never access another client's information, internal notes, internal-only documents, company finance records, audit logs or settings. Client-facing invoices or payment status are not part of the finance foundation; any later client billing feature requires a separate approved design.

## 7. COMMUNICATION SYSTEM

Build an internal communication centre with:

- Real-time messaging and message history.
- Client conversations, conversation assignment and unread message indicators.
- File attachments.
- Support tickets and human handover.
- Email notifications when an actual provider has been configured and tested.

Prepare for future email-provider integration. Do not pretend email sending works until a provider has been configured and tested.

## 8. PROJECT MANAGEMENT

Administrators should be able to create projects, assign projects to clients and employees, create tasks, set deadlines, update progress, upload deliverables and mark work as completed.

Clients should only see projects assigned to their accounts and tasks explicitly marked client-visible.

## 9. FINANCE RECORD-KEEPING

The first finance feature is a simple, internal record-keeping tool. Monthly accounting remains in Excel; the Workspace stores clean records and exports them. Do not present it as a replacement for Excel or a full accounting package.

- Payments received: received date, client, amount, currency (USD by default), method (`bank_transfer`, `card`, `mobile_money`, `cash`, `other`), reference, note and optional free-text invoice reference.
- Company expenses: expense date, amount, currency (USD by default), editable expense category, payee, who paid, note, private receipt upload and optional client link.
- Dashboard: for a selected calendar month, show income, expenses, profit and expense totals by category. Recalculate from non-void records and update after a successful record change. Keep amounts grouped by currency; do not add unlike currencies or invent exchange rates.
- CSV: export payments and expenses independently for an inclusive date range, with a UTF-8 BOM, header row and one row per record, in a format that opens correctly in Excel. Exclude voided records by default so the export matches dashboard totals; offer an optional “Include voided records” checkbox. Always include record ID and `active`/`void` status. When voided records are included, also include void reason, voided by, voided at and `counts_in_totals` (`yes`/`no`). Preserve positive amounts unchanged and neutralize formula-injection values in every text column, including void reasons; correctly quote CSV fields. Audit each export with actor, timestamp, date range, record types and whether voided records were included.
- Corrections: never hard-delete finance records. Full-access users may edit or void a record with a required reason. Retain the voided row and audit trail.
- Receipts: one current receipt per expense, in a private Storage bucket with opaque object paths. Enforce PDF/JPEG/PNG only and a 5 MB maximum in bucket settings and on the server. Verify actual content with magic bytes, reject empty or mismatched files, sanitize file names, retain replaced file versions, and never render receipts inline. Issue short-lived signed URLs only after a finance-access check; audit every upload, replacement and download.
- No invoicing, quotations, payroll, salaries, tax calculation, bank accounts, recurring expenses or online payment processing in this foundation. Keep stable client/category references and payment invoice-reference text so later invoice linking and recurring-expense support can be added without replacing the initial records.

The company must continue using Excel for monthly accounting. Before any real finance data is entered, replace the current Supabase secret key and confirm that a usable backup is available.

## 10. DATABASE

Create the database through migration files in `supabase/migrations`. Use UUID keys, `created_at` and `updated_at` timestamps where applicable, indexes on foreign keys and common filters, `numeric(12,2)` for money, and USD as the default currency. Do not invent prices: leave the services table empty or use clearly labelled placeholder rates of `0`; I will enter real rates from my price list.

Create these tables:

### Identity and access

- `profiles`: id (same as the auth user id), email, full_name, phone, avatar_url, role, status (`invited`, `active`, `suspended`), job_title, timezone, last_seen_at.
- `clients`: company_name, legal_name, billing_email, billing_address, country, industry, status (`lead`, `active`, `paused`, `ended`), account_manager_id, internal_notes.
- `client_users`: client_id, user_id, is_primary_contact.
- `staff_assignments`: employee_id, client_id, assignment_role.

### Services and hours

- `services`: name, category (`customer_care`, `customer_experience`, `business_operations`, `quality_assurance`, `digital_ai`, `bookkeeping`), description, hourly_rate_usd and active.
- `client_subscriptions`: client_id, service_id, hours_per_month, hourly_rate_usd (a snapshot of the rate at signup), start_date, end_date and status.
- `time_entries`: employee_id, client_id, subscription_id, optional project_id and task_id, work_date, hours, description and billable.

### Work

- `work_requests`: client_id, submitted_by, title, description, service_id, priority, status (`new`, `reviewing`, `accepted`, `declined`, `converted`) and converted_project_id.
- `projects`: client_id, name, description, status (`planned`, `active`, `on_hold`, `completed`, `cancelled`), manager_id, start_date, due_date and progress_percent.
- `project_members`: project_id and user_id.
- `tasks`: project_id, title, description, status (`todo`, `in_progress`, `in_review`, `done`), priority, assignee_id, due_date and client_visible (boolean, default false).

### Communication

- `conversations`: channel (`client_portal`, `website_chat`, `email`), optional client_id, visitor_name, visitor_email, status (`open`, `waiting_for_agent`, `agent_connected`, `closed`), assigned_to, handled_by_ai and last_message_at.
- `messages`: conversation_id, sender_type (`client`, `visitor`, `agent`, `ai`, `system`), optional sender_id, body, created_at and read_at.
- `message_attachments`: message_id and document_id.
- `tickets`: client_id, created_by, subject, description, category, priority, status (`open`, `in_progress`, `waiting_on_client`, `resolved`, `closed`), assigned_to and due_at.
- `ticket_comments`: ticket_id, author_id, body and is_internal. Internal notes must never be visible to clients.
- `agent_presence`: user_id, status (`online`, `away`, `offline`) and last_heartbeat_at.

### Money

- `finance_access`: one active per-user permission level (`view` or `full`) for staff; retain grant/revoke/change history and audit each change. The Super Administrator has implicit full access. Assigning the accountant role provisions a `full` grant by default; the owner may change or revoke it.
- `payments_received`: received_on, client_id, amount `numeric(12,2)` greater than zero, currency default `USD`, method, reference, note, optional free-text invoice_reference, creator/editor timestamps and void metadata (who, when, reason). Do not require an invoice row.
- `expenses`: expense_date, amount `numeric(12,2)` greater than zero, currency default `USD`, category_id, payee, paid_by, note, optional client_id, private receipt metadata, creator/editor timestamps and void metadata.
- `expense_categories`: editable category names with an active/inactive state. Do not hard-delete categories used by records; deactivate them instead.
- All finance amounts use `numeric(12,2)` with positive-amount checks and currency validation. Aggregate and report each currency separately; do not perform foreign-exchange conversion.
- Make future invoice linkage possible without requiring an invoice now: retain the optional text invoice reference and add a nullable invoice foreign key or relation only in a separately approved invoice phase. Do not create recurring-expense machinery now.
- Any later quotations, invoices, numbering, balances or client-facing billing require a separate approved design. Finance records in this foundation are company-internal and are never exposed to clients.

### System

- `documents`: client_id, optional project_id, uploaded_by, name, storage_path, mime_type, size_bytes, category (`deliverable`, `contract`, `invoice`, `quotation`, `report`, `other`), visibility (`internal_only`, `client_visible`).
- `notifications`: user_id, type, title, body, link and read_at.
- `audit_logs`: actor_id, action, entity_type, entity_id, old_data, new_data, ip_address and created_at. Append-only; nobody can update or delete records.
- `workspace_settings`: key, value (json) and updated_by. Holds company profile, support hours, email sender addresses and invoice defaults.

Propose any database design changes before applying them. Never drop tables without my explicit permission.

## 11. SECURITY (NON-NEGOTIABLE)

### Row Level Security

- Enable RLS on every table in the `public` schema.
- Use `SECURITY DEFINER` helper functions with a fixed `search_path`, such as `current_user_role()`, `is_staff()`, `is_admin()`, `user_client_ids()` and `is_assigned_to_client(client_id)`.
- Use helper functions in policies to avoid recursive policy problems.
- Staff policies depend on role and assignment. Client policies depend on `user_client_ids()`.
- Clients must not see other clients' rows, internal notes, internal ticket comments, internal-only documents, other users' financial data, audit logs or workspace settings.
- Every finance-table and receipt-metadata policy must use a fixed-search-path helper such as `has_finance_access(required_level)`, which checks active profile, finance permission and JWT AAL2. Use `view` for reads and `full` for writes, voids and export data. Receipt Storage object policies deny direct `anon` and `authenticated` access for all operations; the server routes enforce the finance level before using Storage. No finance table or receipt object may be readable by a client.
- Finance client selectors/reports must use a narrowly scoped, AAL2/finance-protected lookup that returns only client IDs and company names. Do not grant accountants broad reads of `clients`, which also contains billing and internal company data.
- Grant access to new finance tables and RPCs explicitly and least-privilege because automatic API grants are disabled. Use the authenticated user's session and RLS for finance records and metadata; never use service role for those database operations. A server-only receipt route may use the service-role Storage client only to upload files or create signed URLs, never in browser code. Finance audit events must not expose amounts, notes, receipt paths or other record contents to users without finance access.
- The existing admin audit-log policy must not expose finance events to administrators without finance access. Restrict finance audit-event reads to the Super Administrator or an AAL2 user with at least `view` finance access; ordinary audit-log access does not imply finance access.
- The export route must require `full` access and audit the actor, timestamp, export type and date range before delivering a file. A protected database export-row function can let the SQL security test prove a view-only user is denied the export data path. A user who can view information can still manually copy what they see; software cannot make visible information impossible to copy.

### Authentication

- Use email and password, email verification, invitation links and password reset. There must be no public registration page.
- Require TOTP two-factor authentication for `super_admin` and `admin`; make it available to other users.
- Protect routes in three places: request interception for redirects/session refresh, server-side checks in every page/action/route handler, and RLS in the database. Request interception alone is never enough.
- Check account status on protected requests so suspended users cannot continue using existing sessions.
- Rate-limit login, invitation and password reset.

### First Super Administrator

- Create a one-time local server-side bootstrap script that reads `SUPER_ADMIN_EMAIL` from the environment, creates or invites that user and assigns `super_admin` in `profiles`.
- Refuse to run if a `super_admin` already exists.
- Registering with the same email later must never grant administrator rights.

### Secrets and environment

- Use the Supabase service-role/secret key only in clearly named server-only code (for example, `lib/supabase/admin.ts` with `import "server-only"`). Never expose it in browser code or a `NEXT_PUBLIC_` variable.
- Never invent, hard-code, print or commit credentials.
- Keep `.env.example` with variable names only. Confirm `.env*` files are ignored by Git.
- Put actual local secrets in `.env.local`; never paste them into chat.

### Files

- Use private Storage buckets only and short-lived signed URLs after an authorization check.
- Use the folder convention `{client_id}/{project_id or general}/{uuid}-{filename}`.
- Receipt bucket object policies must block direct access from `anon` and `authenticated`, including when broader Storage policies exist. Do not change global grants on the shared `storage.objects` table.
- Validate file type and size, sanitize file names, and never execute or render uploaded content inline.
- Finance receipts use a finance-specific private bucket and opaque paths; allow only PDF/JPEG/PNG up to 5 MB, enforced in bucket settings and on the server. Verify magic bytes, reject empty or mismatched files, sanitize file names, retain replaced file versions, and never render them inline. Require AAL2 and the appropriate finance level in server routes. Log each download request and denial before returning; do not issue a signed URL if the audit write fails. Signed URLs expire within 60 seconds. Use service role only for Storage API upload and signed-URL operations; use the caller's session for authorization, audit RPCs and receipt metadata.

### Application

- Validate all input with zod on the server, even when the client also validates it.
- Add security headers, including Content Security Policy, `X-Frame-Options` and `Referrer-Policy`.
- Log security-relevant actions to `audit_logs`: logins, role changes, invitations, suspensions, deletions, document downloads and invoice changes.
- Log every finance permission grant, revoke or level change, finance record create/edit/void, expense-category change, receipt upload/replacement/download and CSV export. Export audit data includes actor, timestamp, range, record types and whether voided rows were included. Keep finance audit payloads minimal and apply access controls so the audit trail does not become a side channel for finance data.

## 12. DESIGN

- Create a premium, modern, calm SaaS interface with Quozira branding. Ask me for the logo and brand colours, or ask me to confirm values copied from the website. Put colours in Tailwind theme tokens so they can be changed in one place.
- Provide a clear Admin sidebar layout and a simpler, friendlier Client Portal layout. Users must always be able to tell which side they are on.
- Make the interface responsive for desktop and mobile.
- Every list needs search, filters, sorting, pagination and an empty state; add CSV export where it makes sense.
- Every form needs accessible labels, validation, loading state and error/success messages. Confirm destructive actions.
- Show times in the viewer's timezone. Quozira operates 24/7; never assume office hours.
- Support keyboard navigation, visible focus states, screen-reader-friendly status badges and adequate colour contrast.

## 13. WORKING RULES

- Plan first, build second. For every phase, inspect the repository, summarize what exists, list every file and migration you propose to create or change and explain each in plain language. Wait for my approval before making major changes.
- Work on one phase at a time. Never start the next phase until I say so or build features from a later phase early.
- Before I run any database change, show me the complete contents of each SQL file in chat and wait for approval. I apply migrations manually in the Supabase SQL Editor, one file at a time; explain what each command does and its expected result. After each migration, provide a read-only verification query and its expected result. Security test scripts must use synthetic fixtures in one transaction and end with `ROLLBACK`.
- Never apply an unapproved migration to a hosted project. Before any real finance data is entered, remind me to replace the Supabase secret key and confirm backups are available.
- Work feature by feature. After each feature, tell me exactly how to test it and what I should see.
- Never delete or overwrite working files, run destructive Git commands, drop database tables or force-push without my explicit permission.
- Explain every command before asking me to run it: what it does, why, and what normal output looks like.
- Keep `docs/PROGRESS.md` up to date with what is done, decided, pending and any known issues.
- Keep `docs/PERMISSIONS.md` up to date with a permissions matrix that matches the database policies.
- If a requirement is ambiguous, ask one clear question rather than guess. Do not invent prices, legal text, company details or API behavior.
- Use reusable components, small files, meaningful names and comments only where the logic is not obvious. Provide loading, empty and error states on data screens.
- Before calling a phase finished, run type-check, lint and a production build. Report the actual results, including anything that could not be tested.
- Do not install extra major dependencies without explaining why and getting my approval.
- Do not pretend email, payments or the chat bridge work until configured and tested.

## 14. IMPLEMENTATION PHASES

Each phase ends with working code, migrations as needed, updated `docs/PROGRESS.md`, a test checklist for me, and a passing type-check, lint and production build. Report honestly if anything could not be tested.

### Phase 1: Foundation, database and authentication

- Inspect the repository and report the Next.js version, dependencies, folder layout and anything that conflicts with this specification.
- Configure the approved stack: Tailwind, shadcn/ui, zod, react-hook-form and Supabase packages.
- Create `.env.example`, check `.gitignore`, and set up browser, server and admin Supabase clients.
- Write migrations for profiles, role enum, fixed-search-path helper functions, `audit_logs` and `workspace_settings`, with RLS.
- Build login, forgot/reset password, invitation acceptance, MFA enrollment, request interception/session refresh and role-based redirects (`/admin` versus `/portal`).
- Guide me through Supabase dashboard configuration one click at a time:
  1. Disable public sign-ups and require email confirmation.
  2. Set the Site URL and redirect URLs for `http://localhost:3000`, Vercel preview URLs and `https://workspace.quozira.com`.
  3. Configure custom SMTP using my Zoho EU mailbox. Explain Zoho app passwords and the EU server address.
  4. Enable TOTP MFA.
  5. Copy the project URL and keys into `.env.local`.
- Test that an unknown user cannot register, a logged-out visitor is redirected to login, and a `client` cannot open `/admin`.

### Phase 2: Super Administrator and admin dashboard

- Create the bootstrap script and my first `super_admin` account, with MFA required on first login.
- Build the admin layout: sidebar, topbar, user menu and notification bell (UI only).
- Build a dashboard with real database counts for clients, active projects, open tickets and unpaid invoices. Show honest zeroes and empty states, never fake numbers.
- Build the workspace settings page for company profile, support hours, sender email addresses and invoice defaults.
- Build a read-only, filterable audit log viewer.
- Test that I can log in with MFA and a second test admin cannot edit or remove me.

### Phase 3: Clients, client users and the Client Portal shell

- Build client company management. Invite client users by email server-side using the service-role client and write audit logs. Support resending and revoking invitations and suspending accounts.
- Build the Client Portal layout, dashboard and account page, including profile updates, password changes and MFA.
- Add a development-only seed script creating two test client companies with users to prove isolation.
- Test that a user from Client A cannot read, guess a URL for, or query records belonging to Client B. Automate or script the check and report the result.

### Phase 3B: Finance foundation (plan approved; implementation in progress)

- Add the `accountant` PostgreSQL enum value in its own migration; commit that migration before any subsequent migration or code uses the value. Do not write application code that references the enum before that commit.
- Add the separate finance permission model (`view` or `full`), Super Administrator-only grant/revoke/level-change controls and audit events. The Super Administrator has implicit full access; assigning the accountant role provisions a `full` finance grant that the owner can change to `view` or revoke; managers, administrators and other staff need an explicit Super Administrator grant. Administrators do not receive access by role.
- Require active accounts and MFA AAL2 for every finance screen, data query, write, void, export and receipt URL. Use a fixed-search-path `has_finance_access(required_level)` helper in every finance policy. Clients receive no company-finance access.
- Build payments received, expenses, editable expense categories, month/currency-grouped finance dashboard, void-with-reason corrections, protected Excel-ready CSV exports and private receipt uploads. Keep the system as an Excel companion; exclude invoices/quotations, payroll/salaries, tax, bank accounts, recurring expenses and online payment processing.
- Use explicit least-privilege grants for every table/function/bucket; automatic new-table API grants are disabled. Keep finance records inaccessible through service-role access.
- Create separate SQL migration files for the role enum, finance permissions/helper, finance tables/policies, and private receipt bucket/policies as needed. Present each complete SQL file before the owner applies it manually, one at a time; follow each with a read-only verification query and expected result.
- Add a single-transaction, synthetic-fixture SQL security test ending in `ROLLBACK`. Prove employee, ungranted manager, ungranted administrator and client read denial; view-only denial of database writes/voids/export data; and AAL1 denial. Separately test the application CSV route, default exclusion of voided entries and the optional include-voided output.
- Before any real record is entered, replace the Supabase secret key and confirm backups are available.

### Phase 4: Services, projects, tasks and work requests

- The owner has explicitly approved local Phase 4 implementation. Do not apply its migration or make other hosted changes without separate approval.
- Build the services catalogue and client subscriptions with hours per month, rate snapshots and calculated monthly cost.
- Build time tracking so employees can log hours against a client, subscription and optional project. Show hours used versus purchased per client and month in admin and client views.
- Build projects and tasks with assignments, deadlines, status and progress. Clients see only their projects and tasks marked `client_visible`.
- Build portal work requests and an admin screen to review requests and convert them into projects.
- Test that employees see only assigned clients and clients see only their own projects.

### Phase 5: Live chat, conversations and support tickets

- The owner selected Option A on 2026-12-09: keep both Supabase projects and access the website chat project from the workspace server only, using server-side credentials. Never expose chat service credentials in the browser.
- Before coding, obtain the existing chat table definitions and website `/api/chat` request/response behavior. Do not change them without approval.
- Build the staff inbox with conversations, unread indicators, filters (mine, unassigned, waiting for agent), assignment, notes, history, file attachments and real-time updates.
- Add agent presence (online, away or offline) with an accurate heartbeat and a safe way for the website to ask whether any agent is online.
- Support this handover behavior (the website AI implements its side):
  - The AI answers first; do not show a "talk to a person" button.
  - Only if the customer requests an agent or the AI cannot answer does the conversation move to `waiting_for_agent`; if an agent is online, it moves to `agent_connected` when one accepts.
  - If no agent is online, the AI says it cannot connect them now and keeps helping.
  - The agent's first message introduces them by name.
- Build Client Portal messaging and support tickets with categories, priorities, internal notes and status changes.
- Test that a client message appears for the assigned agent within seconds and clients never see internal notes.

### Phase 6: Email and notifications

- Build in-app notifications for new messages, assignments, ticket updates and invoice events, including a bell, unread count and mark-as-read action.
- Prepare a provider-neutral email notification module for Zoho SMTP (EU) or another provider I choose. Read sender addresses from settings (for example, support@ for tickets and finance@ for invoices).
- Until an email provider is configured and tested, clearly show "email not configured". Provide a test-email control and log every send attempt and result.
- Add notification preferences per user.

### Phase 7: Quotations and invoices (future; approval required)

- If approved later, build quotations and invoices with line items, USD totals, status flow, atomic numbering and PDF downloads.
- Consider adding a nullable invoice link to existing payments; preserve their original free-text invoice reference and audit trail.
- Tax calculations, balances, aging and client-facing invoices need a separate approved design. Do not expose Phase 3B company finance records to clients.
- Do not implement online payment processing until I choose and configure a provider. Keep the module ready for a provider later.

### Phase 8: Documents and reports

- Build document libraries per client and project, with versions where practical, categories and `internal_only` or `client_visible` visibility.
- Build the deliverables flow: staff upload, mark client-visible, notify the client and allow downloads.
- Build reports for hours by client, project status, ticket volume and response times, revenue and outstanding invoices, with date filters and CSV export.

### Phase 9: Staff management and fine-grained permissions

- Build employee accounts, roles (including the Phase 3B accountant role), client/project assignments, suspension and reactivation.
- Build per-role permission screens that match `docs/PERMISSIONS.md`.
- Keep finance grants distinct from role management; only the Super Administrator manages grants, revocations and finance levels.
- Add a staff activity overview for hours logged, open tasks and conversations handled.

### Phase 10: Security review, deployment and production readiness

- Review RLS for every table. Document who can select, insert, update and delete, and prove it with tests.
- Check dependencies, secrets, security headers, rate limits and file upload abuse protections.
- Add error monitoring and a health-check route.
- Guide Vercel deployment: environment variables, preview versus production Supabase settings, and `workspace.quozira.com` (DNS is managed in Vercel).
- Prepare a backups plan, short admin handbook and go-live checklist.

## 15. OUT OF SCOPE

Do not build, or leave half-built stubs for, online payment processing, a native mobile app, AI-generated replies inside the workspace, multi-language support, public marketing pages (the separate website handles those), or any integration I have not approved.

### Product roadmap (documentation only; not build authorization)

- **Version 1:** Client companies and Client Portal, simple internal finance record-keeping, and messaging with clients.
- **Version 2:** Projects, hours tracking, support tickets and the website chat connection.
- **Later, only if needed:** Invoices, salaries and staff records (each highly sensitive and requiring its own explicit permission), equipment, sales pipeline and company documents.

This version roadmap is documentation only. It does not authorize implementation of a phase or feature; the one-phase-at-a-time approval rule still applies. Before implementation, align the detailed phase plan so client messaging is in Version 1 while tickets and website chat are Version 2.
