# Quozira Workspace Progress

## Current phase

### CRM pipeline — applied to hosted project, UI live behind flag

- Blueprint gap-analysis module 1: sales/CRM coverage.
- Migrations **applied to hosted project `lbwwriudfloititrlzae`** (verified 2026-12-15 via SQL Editor, "Success. No rows returned" each): `supabase/migrations/20261214000000_crm_pipeline.sql` (leads, opportunities, activities) and `supabase/migrations/20261214010000_crm_contracts.sql` (contracts + `CTR-YYYY-NNNNN` numbering). Verification query confirmed all 11 new tables exist.
- Tests: `npm run test:crm:local` passed 17/17; `npm run test:crm-contracts:local` passed 12/12 PGlite assertions.
- Admin UI behind `CRM_ENABLED=false`: `/admin/crm` overview with pipeline stats and activity log, `/admin/crm/leads` + lead detail (status pipeline, won→client link, lost→reason, activity timeline), `/admin/crm/opportunities` (pipeline cards with stage/probability/follow-up updates), `/admin/crm/contracts` (auto-numbered contracts with status workflow). Staff can view and log activities; only super_admin/admin/manager create and update records.
- Sales navigation group added to the admin shell, gated by the flag.
- `CRM_ENABLED=true` set in `.env.local`; Sales nav visible after dev-server restart.
- Deferred by owner decision: `supabase/migrations/20261214020000_purchasing_payables.sql` exists as an unverified draft (suppliers, purchase requests, bills, payments, finance-gated bank details) — do not apply or test until the purchasing module is scheduled.

### Bank accounts, receivables aging, HR leave, approvals — applied to hosted project

- Blueprint gap-analysis modules 4–6.
- Migrations **applied to hosted project `lbwwriudfloititrlzae`** (verified 2026-12-15): `20261214030000_bank_accounts_ar_aging.sql`, `20261214040000_hr_leave.sql`, `20261214050000_approval_engine.sql`. `20261214020000_purchasing_payables.sql` remains an unverified draft — NOT applied, per owner decision.
- `supabase/migrations/20261214030000_bank_accounts_ar_aging.sql` — `bank_accounts` + `bank_transactions` (signed amounts, categories, optional invoice/payment matching, reconcile lock + audit) and `finance_ar_aging(date)` RPC with current/1-30/31-60/61-90/90+ buckets. AAL2 finance-gated (`has_finance_access`). Test: `npm run test:bank-ar:local` — 17/17 PGlite assertions.
- `supabase/migrations/20261214040000_hr_leave.sql` — `leave_types` (seeded: annual/sick/unpaid/other), `leave_requests` with overlap guard, self-service vs manager approval workflow, no self-approval, `hr_leave_usage` balance function, audit on status changes. Test: `npm run test:hr-leave:local` — 14/14 assertions.
- `supabase/migrations/20261214050000_approval_engine.sql` — `approval_rules` (entity type + amount-range → approver role, admin-managed) and `approval_requests` (one pending per entity, no self-decision, decided requests immutable, audit). `find_approval_rule` RPC. Test: `npm run test:approvals:local` — 13/13 assertions.
- HR leave UI added: `/admin/hr/leave` — balances via `hr_leave_usage`, self-service requests, manager approval queue (approve/reject + note), leave type admin; all staff see the Workforce nav group. `APPROVALS_ENABLED` UI added: `/admin/approvals` — raise requests, manager decision queue, admin-managed routing rules.
- Flags in `.env.local`: `BANK_ACCOUNTS_ENABLED=true`, `CRM_ENABLED=true`, `HR_LEAVE_ENABLED=true`, `APPROVALS_ENABLED=true` — all four modules live after dev-server restart.
- Finance UI behind `BANK_ACCOUNTS_ENABLED`: `/finance/bank` (accounts with live balances, transaction entry with invoice matching, reconcile/unreconcile, edit) and `/finance/aging` (per-currency AR aging buckets, by-client and invoice detail, as-of date picker); nav items gated in `src/app/finance/layout.tsx`.
- Bank statement CSV import added: `20261215000000_bank_import_batches.sql` (**applied to hosted project** 202612-15) adds `bank_import_batches` + `bank_transactions.import_batch_id`; client-side CSV parser with column auto-detection, debit/credit support, preview, and bulk import on `/finance/bank`. Test: `npm run test:bank-import:local` — 9/9 PGlite assertions.
- Double-entry ledger added: `20261216000000_ledger_core.sql` (**applied to hosted project**) — `ledger_accounts` (chart of accounts, seeded starter CoA), `journal_entries` (auto `JE-YYYY-NNNNN` numbering, draft→posted→void workflow, balanced-posting enforcement, posted entries immutable) and `journal_lines` (draft-only edits, exactly one of debit/credit per line). `ledger_trial_balance(date)` RPC. Full audit triggers. Test: `npm run test:ledger:local` — 12/12 PGlite assertions.
- Ledger UI behind `LEDGER_ENABLED` (now `true` in `.env.local`): `/finance/ledger` — dynamic-line journal entry form with live balance check, draft line management, post/void/delete, chart of accounts CRUD, trial balance with as-of picker.
- HR lifecycle added: `20261217000000_hr_lifecycle.sql` (**applied to hosted project**) — `hr_job_openings` (draft/open/on_hold/closed), `hr_candidates` (7-stage pipeline, hired requires employee link, final stages immutable), `hr_onboarding_items` (per-employee checklist, `hr_start_onboarding` seeds an 8-item template idempotently), `hr_performance_reviews` (draft→submitted→acknowledged, no self-review, employees can only acknowledge). Test: `npm run test:hr-lifecycle:local` — 21/21 PGlite assertions.
- HR lifecycle UI behind `HR_LIFECYCLE_ENABLED` (now `true` in `.env.local`): `/admin/hr/recruiting`, `/admin/hr/onboarding`, `/admin/hr/reviews` in the Workforce nav group.
- `database.types.ts` extended with the new tables and RPC signatures.

### Projects and Tasks completion — local implementation

- Added local project planning fields for project code, budget, expected revenue and cost incurred.
- Added task recurrence rule and recurrence end date fields.
- Added migration drafts for project milestones, task checklists, task dependencies and task comments.
- Staff project detail now renders milestone, checklist, dependency and comment controls.
- Client project portal now renders visible milestones, checklist items and client-visible comments.
- Added rollback-only PGlite test `project_tasks_completion_security_local.sql`.
- `npm run test:project-tasks-completion:local` passed 10/10 assertions.
- Standalone TypeScript and production build passed.
- Hosted migration is not applied and no deployment was changed.

### Department and recurring billing local drafts

- A flag-gated `/admin/departments` administration page now lists department reference data and exposes the AAL2 Super Administrator-only starter action.
- The starter action calls `create_starter_departments()` in the signed-in Supabase session; it skips existing names case-insensitively.
- Automatic recurring invoice infrastructure is drafted with schedules, line items and run history.
- The recurring migration drafts automatic `sent` invoices and uses a service-role-only generation RPC. The scheduled runner itself is not added.
- No recurring migration or department migration has been applied to a hosted project.

### Portal quotations and invoice payment claims

- Quotations now have a client-portal view behind `PHASE7_ENABLED`.
- Saving a quotation or invoice locally now sets the issued status to `sent`, so it is eligible to appear in the matching client portal.
- Clients submit an amount, payment date, payment method and transaction/reference number for Finance review.
- Super Administrators and accountants with full finance access can approve or reject claims.
- Approval records the submitted payment date as `payments_received.received_on`, updates invoice balance and status, and creates an audit event.
- An additive migration draft is stored at `supabase/migrations/20261213010300_portal_documents_and_payment_date.sql`; it has not been applied or hosted-tested.

### Desk — Departments and Routing addendum (Version 1, local draft)

- [ ] `DEPARTMENTS_ENABLED` local draft flag and server-only availability helper
- [ ] Department, membership, canned-reply and transfer migration drafts
- [ ] Additive ticket department/visibility migration draft
- [ ] Private department attachment migration draft
- [ ] Zoho mailbox planning map
- [ ] Rollback-only PGlite security test
- [ ] Hosted SQL review and S1 approval
- [ ] Local portal/staff Desk UI
- [ ] Realtime unread counts and Supabase RLS workflow verification

The department draft was added locally behind `DEPARTMENTS_ENABLED=false`. It includes all 34 named departments in the starter RPC data, restricted defaults for Legal, Board, Corporate Secretariat, Office of the President, Chief Executive Office, Human Resources, Finance, Accounting, Data Protection and Security, and explicit membership tables. No starter department SQL seed is run; creation is performed by an AAL2 Super Administrator through `create_starter_departments()`. No migration has been applied and no hosted or website project was touched.

Phase 4: Services, subscriptions, projects, tasks, time entries and work requests — **schema applied to the configured hosted Supabase project and enabled in the local app (2026-12-09).** The owner explicitly approved applying and enabling Phase 4. Read-only checks confirmed all seven Phase 4 tables have RLS, 21 policies and 14 triggers exist, and the core usage/rate/conversion RPCs are present. The owner has postponed remaining authenticated staff/client workflow tests; no hosted test fixtures were added. `PHASE4_ENABLED=true` is set only in local `.env.local`; `.env.example` remains off by default and no deployment environment flag was changed. The SQL Editor applied the Phase 4 schema and catalogue-visibility SQL; the project has no `supabase_migrations.schema_migrations` ledger, so reconcile migration tracking before any future CLI `db push`.

Phase 5: **Support-ticket client/staff screens and server actions are implemented locally, and the base ticket schema has been applied to the configured hosted Supabase project on 2026-12-10 after owner approval.** The app includes ticket submission/replies, separate list/detail pages, staff status/priority triage, administrator assignment to active staff assigned to the ticket's client, client-visible comments, internal staff notes, status history, and open-ticket dashboard counts. Read-only verification confirmed all three base ticket tables have RLS, six policies and four triggers exist, and the expected functions exist. The SQL Editor used a manually condensed equivalent of the checked-in base migration rather than a byte-for-byte execution; compare hosted definitions against the migration before claiming exact parity. `PHASE5_ENABLED=true` is set only in local `.env.local`; `.env.example` and deployment flags remain off. Private ticket attachment upload/download code and its additive migration are implemented locally. The owner approved applying the attachment migration, but the Supabase dashboard requires sign-in and no authenticated CLI or database connection is available here, so it remains unapplied and `PHASE5_ATTACHMENTS_ENABLED=false`. A client Messages page reads/replies to existing website chat conversations from the separate chat project, matched to a confirmed account email. An administrator-only Workspace chat inbox now reads and replies to waiting/human-handled conversations. Both surfaces remain gated off by `PHASE5_MESSAGES_ENABLED=false` and unavailable server-only chat credentials. The new inbox has no real-time updates, agent assignment or presence; the existing support-agent chat inbox remains in the separate integration project. The SQL Editor project has no `supabase_migrations.schema_migrations` ledger; reconcile migration tracking before any future CLI `db push` and do not rerun the non-idempotent base ticket migration. No workflow tests were run and no sample tickets were created at the owner's request.

On 2026-12-10, Phase 5 attachment work was expanded locally: the private ticket migration passed a fresh PGlite test with 8/8 assertions covering RLS, service-role access, private bucket settings, MIME restrictions, browser Storage denial, and size constraints. The test is restricted to local PGlite and does not establish hosted migration state. Client website-chat email matching was hardened to case-insensitive matching for both reads and replies. Hosted attachment migration application, chat credentials, external chat inbox work, sample tickets, and authenticated workflow tests remain owner- or separate-project-dependent.

On 2026-12-10, a Phase 6 local implementation foundation was added. The notification migration defines in-app notifications, per-user preferences, email-attempt logging, RLS, ticket/work-request notification triggers, and an append-only-safe test boundary. A PGlite runner passed 8/8 local assertions before this activation work. After explicit owner approval, `20261210030000_phase6_notifications.sql` was applied through the Supabase SQL Editor. Read-only verification confirmed all three tables exist with RLS, six policies and five triggers exist, and all expected functions exist. The Notifications page initially showed “migration pending” because `authenticated` lacked the table-level `SELECT` grant on `email_attempts`; the existing admin-only RLS policy could not apply without that grant. After separate explicit approval, the guarded additive migration `20261210070000_phase6_email_attempts_select_access.sql` was applied. Read-only verification confirmed the grant is present, RLS remains enabled, and the admin-only policy remains present. The page now distinguishes missing tables from other query failures. TypeScript and targeted ESLint passed; a browser refresh after the hosted correction was not verified because the browser was in active use. The app has a shared Notifications page, unread bell, preference controls, and a rate-limited SMTP test sender that records and audits outcomes. Local SMTP credentials are blank, automatic ticket/work-request email delivery is not implemented, and no email was sent. Do not rerun the original non-idempotent migration.

On 2026-12-10, the Phase 7 local foundation was added with the `PHASE7_ENABLED=false` fail-safe flag. The migration adds quotations, quotation line items, invoices, invoice line items, atomic quotation/invoice numbering, AAL2 finance-access policies and RLS. The finance navigation includes gated quotation and invoice screens, line-item creation, status actions, and browser Print/Save as PDF document views. The Admin overview's Phase 7 metric links directly to the quotations and invoices screens. A read-only hosted preflight confirmed the finance foundation exists and no Phase 7 tables existed, but it found the hosted `has_finance_access` function granted all AAL2 accountants both `view` and `full`, ignoring their stored grant level. The hosted permission correction `20261210060000_finance_access_level_enforcement.sql` was approved and applied, and the corrected function definition was read-only verified. The hosted Phase 7 migration `20261210040000_phase7_quotations_invoices.sql` was then approved and applied. Read-only verification confirmed all five document tables exist with RLS enabled, and `next_finance_document_number(text,text)` exists. Browser verification showed the quotations and invoices pages with create forms and empty-list states. No dependency was added, no online payment processing was implemented, and no real PDF file is stored or generated. A PGlite migration test previously passed 8/8 assertions against the local Phase 7 migration.

On 2026-12-10, the Phase 8 local foundation was added with `PHASE8_ENABLED=false`. It adds private client document metadata and versions, a private 10 MB Storage bucket for PDF/DOCX/XLSX/JPEG/PNG files, browser-denied Storage access, client/internal visibility, project/client scope enforcement, staff-upload paths, client download paths and operational reports with Excel-safe CSV export. The PGlite migration test passed 8/8 assertions. The hosted migration was then applied after read-only prerequisite verification confirmed the foundation tables and Storage objects were present and neither document tables nor the private bucket existed. Uploads now validate file extensions and magic bytes and remove partial document metadata if Storage upload fails. The hosted migration/Storage and end-user upload/download/report workflows still require verification. `PHASE8_ENABLED=true` is set only in local `.env.local`.

On 2026-12-10, the uploaded document titled "hj" was diagnosed and repaired. It had a real private PDF object and 10,489 bytes, but no `client_document_versions` row, so the download route returned "Document file not found." The missing version row was restored with the existing uploader, Storage path, PDF content type and 10,489-byte size. The server-side signed URL returned HTTP 200 with `%PDF-` content. The download route now creates a 60-second signed URL for browser preview instead of forcing a download. Upload cleanup also now removes orphan document metadata when version insertion fails.

On 2026-12-10, Phase 9 UI work began locally. The Staff profiles page now shows month-to-date logged hours, open assigned tasks and open assigned tickets for accessible staff. The Administration navigation also includes a read-only Role permissions matrix based on `docs/PERMISSIONS.md`. This work does not change roles, finance grants, assignments or database policies and does not constitute hosted Phase 9 migration or workflow validation.

On 2026-12-10, Phase 10 local production-readiness work began safely. Added a public `/api/health` route that returns only service readiness and `cache-control: no-store`, with no secret or database details. Added a failed-sign-in audit action; the audit event excludes password, email, MFA secret and session cookies. Broad staff MFA enforcement, admin recovery, hosted Auth settings, email, DNS, deployment and paid monitoring remain gated by the owner approval stops.

On 2026-12-11, the active implementation queue validation pass completed locally:
- `npm run lint` passed.
- `npm run build` passed; Next.js compiled and generated all 70 static routes.
- Phase 4 passed 27/27 PGlite assertions.
- Staff MFA passed 11/11 PGlite assertions.
- Phase 5 attachments passed 8/8 PGlite assertions.
- Phase 6 passed 13/13 PGlite assertions.
- Phase 7 passed 8/8 PGlite assertions.
- Phase 8 passed 8/8 PGlite assertions.
- Staff work tracking passed 28/28 PGlite assertions.

These checks validate local source and isolated database behavior only. They do not verify hosted migration parity, an authenticated browser workflow, SMTP delivery, DNS, deployment, or owner-controlled hosted actions. No hosted database, Auth, Storage, Vercel, email, secret or DNS change was made during this pass.

## Go-live checklist

The owner-approved checklist and verbatim safety addendum are in [GO_LIVE_CHECKLIST.md](./GO_LIVE_CHECKLIST.md) and [GO_LIVE_ADDENDUM.md](./GO_LIVE_ADDENDUM.md). Follow the addendum's ownership labels, S1-S5 approval stops, sequencing, and end-of-item **GO-LIVE ITEMS STILL OPEN** report. Items 1 and 2 are scheduled immediately after the current stop point. No hosted changes, secret handling, paid service, or new dependency without the required approval.

## Resumed work queue (2026-12-08)

0. **Item 0: Design and navigation (UI only)** — active now. Inspect and redesign the admin and Client Portal shells, navigation, and requested screen areas without changing routes, data behavior, permissions, authentication, MFA, proxy, database policy, or Supabase settings. Ask for website screenshots/design tokens/logo; use a clearly temporary neutral token palette while brand details are pending. Do not add a dependency without approval.
0b. **Item 0b: Profiles and positions** — active. Review and finalize separate existing-row-safe profile-access and private-photo migrations plus a rollback-only security test. Earlier draft copies were applied only to the isolated loopback database; this is not approval to run revised SQL. Show each complete migration and test as plain text, explain the exact local test steps, and wait for separate approval before any SQL execution. Build profile/photo UI with Item 0 (design) and the staff-invitation UI identified by the owner as Item 4. No hosted changes without separate approval.
1. [x] Apply the Phase 4 schema and catalogue-visibility SQL to the configured hosted Supabase project after owner approval; enable `PHASE4_ENABLED=true` in local `.env.local`. Keep `.env.example` and deployment flags off by default until separately configured. Reconcile the absent Supabase CLI migration ledger before any future `db push`.
2. Verify the existing finance screens against the finance schema and report findings before changing finance code; do not rebuild those screens.
3. Complete the first working Phase 4 slice: services, subscriptions and client service/usage views.
4. Finish authenticated Phase 4 workflow testing and test-data cleanup.

### Item 0 progress

- The requested queue entry is **Item 0: Design and navigation (UI only)**. This remains active and is not complete.
- Improved the admin and Client Portal shell headers as UI-only presentation changes. Headers remain sticky and responsive, navigation uses the current route to mark the active page, and the admin navigation scrolls horizontally on narrow screens instead of wrapping unpredictably.
- Removed the automatic dark browser theme override from the global shell so dark-mode preferences do not turn the light workspace shell into an inconsistent dark background. Route behavior, authorization, MFA, data queries and database policies were not changed.
- Started the UI-only side-menu and brand-shell implementation. The app now uses centralized brand CSS variables for neutral temporary colors, radii and shadows.
- Added reusable app-shell and UI primitives for the admin, finance and Client Portal layouts. The exact website brand values are pending screenshots or supplied design values.
- Implemented the first sidebar shell: desktop left sidebar with persistent collapse state, mobile slide-in drawer, Escape/overlay/close/link dismissal, focus return and visible current-page states.
- Added Lucide icons, grouped navigation, account identity and sign-out placement for Admin, Finance and Client Portal layouts.
- Added centralized temporary brand tokens for colors, radii and shadows in `src/app/globals.css`.
- Applied the first supplied desktop homepage screenshot: deep navy, royal blue, clean white surfaces and high-contrast text to the central brand tokens.
- Updated the login page and admin overview with the new temporary brand palette.
- Browser-checked `/login`; the page rendered successfully with the branded navy canvas and blue primary button.
- The `/portal` route exists. A direct unauthenticated HTTP request correctly redirects to `/login?next=%2Fportal`; it requires a signed-in active client profile to render. The earlier browser 404 has not yet been reproduced with an authenticated client session and is not evidence of a missing route.
- The shared shell and first admin overview/login styling are implemented, but the requested page-by-page design pass across MFA, client administration, finance, settings, audit logs, and the portal is still in progress.
- Mobile homepage, header close-up and button close-up screenshots are still needed before the remaining exact spacing, typography and interaction states can be matched.

### Item 0 browser test script

- Open the Workspace at a desktop width and sign in as the Super Administrator.
- Open `/admin`: confirm a left sidebar, a menu button, the overview and administration groups, the active-page highlight and the account/sign-out area.
- Collapse the sidebar with the menu button; refresh the browser once; confirm the collapsed icon strip remains selected only for this browser.
- At a narrow width or the browser developer-phone view, open the menu; confirm a slide-in drawer, dark overlay and close button.
- Press Escape and confirm focus returns to the menu button.
- Open a drawer item and confirm it closes before navigating.
- Tab through the drawer and confirm focus stays visible and returns to the menu button on close.
- Sign in as the test client and open `/portal`; confirm the simpler sidebar and only account/portal items, with no admin or finance links.

### Item 0b progress

- Prepared separate existing-row-safe drafts for profile self-service and profile-photo/client-team access:
  - `20261208230000_profiles_self_service_and_access.sql`
  - `20261208230100_profile_photos_and_client_team.sql`
- Corrected the draft SQL output column name `position` to a quoted identifier before review.
- Prepared `supabase/tests/profile_access_security.sql` as a rollback-only synthetic test for self-profile field boundaries, AAL2 position/visibility changes, company-scoped assigned staff and avatar visibility.
- The draft migrations and rollback test have run only against the isolated loopback Supabase stack. The existing profile test covered only four assertions and does not yet prove all newly requested boundaries; revised SQL and expanded tests require review and separate approval before execution. No hosted migration, Auth setting, Storage bucket, profile row or test fixture was changed.
- The UI work is paired with Item 0 design/navigation and the staff-invitation UI the owner refers to as Item 4. The current numbered resumed queue labels Item 4 as authenticated Phase 4 workflow testing and test-data cleanup; retain that existing item and reconcile the staff-invitation label before changing the queue numbering.
- Added revised, separate migration drafts `20261209090000_profiles_display_and_access_hardening.sql` and `20261209090100_profile_photo_cleanup_tracking.sql`, plus `supabase/tests/profile_photo_position_security.sql`. These revised files have not been executed; the rollback-only test still requires SQL review and the owner's explicit approval before any run.
- Added the gated app-side profile page/editor, secure photo upload and delivery routes, initials fallback, profile position/contact settings, staff/client invitation fields, assigned-client-user profiles for assigned staff, and assigned-staff cards for clients. Position remains display-only; invitations and position changes are server-validated, and profile features remain off unless `PROFILES_ENABLED=true`.
- Added staff profile/invitation pages and exposed the signed-in user's profile link and position in the Admin, Finance and Client Portal shells. Repository ESLint, standalone TypeScript, and the production build passed for this revision. Next.js required removing an explicit `runtime = "nodejs"` route setting because Cache Components already uses the Node.js runtime by default.
- Aligned the client invitation form with the temporary brand palette and added explicit validation-message associations for the name and position fields. Targeted ESLint, TypeScript, and production build passed.
- `docs/MASTER_BUILD_INSTRUCTIONS.md` is absent from the workspace. The implementation follows the explicit explain-first, plain-text SQL, rollback-only, approval-stop and no-hosted-change requirements in the owner's task; do not claim compliance with any unseen instructions.

### Item 1 progress

- Added `PHASE4_ENABLED=false` to `.env.example`.
- The runtime gate in `src/lib/phase4/availability.ts` remains fail-safe: only the exact value `true` enables Phase 4 routes and queries.
- Existing Phase 4 pages/actions check the gate before rendering or mutating; no hosted migration or Supabase setting was changed.

### Finance screen follow-up progress

- Added a direct **Manage categories** link from the Expenses page to `/finance/categories`.
- Added the Super Administrator-only **Create starter categories** action. It inserts through the signed-in Supabase session and skips existing names case-insensitively.
- Added soft-delete, restore, voided/deleted history controls and include-history controls to payment and expense screens.
- Added `include_deleted` to the finance export route and CSV columns, and excluded deleted rows from dashboard totals.
- The finance soft-delete/restore migration drafts and tests were executed only against an isolated loopback Supabase stack; they were not applied to a hosted database. The UI still requires the matching schema on its configured database before soft-delete and restore RPC calls work.
- Targeted ESLint, standalone TypeScript and the production build passed after these screen changes.

### Expense category result (2026-12-09)

- Verified in the actual app at `http://127.0.0.1:3000/finance/categories` that the Super Administrator sees **Create starter categories**.
- Clicked the starter button in the running app. It reported creating 13 categories and preserving the existing **Office & rent** category instead of duplicating it. The app's configured database target was not inspected, so this action cannot be conclusively classified as local or hosted; do not treat it as verified hosted or local database state.
- Verified `/finance/expenses` now shows all 14 active category options in the Category dropdown and retains the **Manage categories** link.

### Local SQL execution result (2026-12-09)

- Applied repository migration copies, including the finance soft-delete and profile/photo drafts, to the isolated loopback Supabase database on port 58422.
- No hosted Supabase project or hosted migration history was changed.
- Profile rollback test passed 4 assertions.
- Finance soft-delete rollback test passed 7 assertions: AAL1 denial, accountant denial, view-only edit/delete denial, deleted-total exclusion, restore prior status, void restore and hard-delete/audit protection.
- Read-only verification passed: all 8 deleted metadata columns are nullable; old 4-argument export overload is absent and new 5-argument overload is present; authenticated export execute is granted while anon and service_role are denied; all profile RPCs exist; profile photo bucket is private with 2 MB JPEG/PNG/WebP limits and a restrictive browser-block policy.

## Go-live addendum queue (ordered; does not replace active work)

The user supplied [GO_LIVE_ADDENDUM.md](./GO_LIVE_ADDENDUM.md); preserve its text unchanged. The addendum queue is:

1. **Secret key and backups check — ME + COPILOT:** owner-only key rotation; Copilot provides safe instructions and backup-plan explanation. No secret is requested in chat.
2. **Backups and data exports — ME + COPILOT; next after the current stop point:** owner checks Supabase backup coverage/cost at S2; Copilot builds audit-logged Excel-safe CSVs for clients, payments, expenses, categories, and audit logs, verifies the existing expense/payment exports, and writes `docs/BACKUP_ROUTINE.md`.
3. **Separate production project — COPILOT plans, ME decides at S2:** compare current options/cost lookup; write `docs/REBUILD_FROM_SCRATCH.md`; verify all migrations against an empty local database only.
4. **Staff-wide MFA — COPILOT at S1:** after approval, include manager, employee, accountant; preserve client optional MFA; add safe enrollment and rollback-only test.
5. **Admin recovery/second Super Administrator — COPILOT plans, ME decides at S2:** audited recovery/runbook, no disabling MFA or ad-hoc SQL; owner sets up a second device and two separate recovery-data copies.
6. **Offboarding/onboarding — COPILOT with staff accounts/invitations; ME removes mailbox access:** audited suspend/revoke/reassignment flow, client onboarding checklist; never store client credentials.
7. **Privacy/deletion — OTHER + COPILOT, plan only:** data inventory, visibility, retention questions, anonymisation design; lawyer and accountant review before implementation.
8. **Monitoring — COPILOT plans, ME decides at S2:** logging, health, failed-login alerts, audit review; no service/dependency before approval.
9. **Email limits/notifications — COPILOT + ME:** owner checks Zoho limits; build rate-limited logged sends; keep email status unconfigured until a real test succeeds.
10. **Language — ME decides at S2:** ask about French/other languages; record decision and plan structure if needed.
11. **Mobile — COPILOT with Item 0:** test every main screen at phone widths and fix UI-only issues.
12. **Handbook — COPILOT as features finish:** admin, accountant, agent, and client guides under `docs/handbook/`.
13. **Contracts/policies outline — OTHER + COPILOT:** lawyer-reviewed outlines and questions; no final legal text.
14. **Costs — ME + COPILOT before deployment:** `docs/COSTS.md`, provider links, blank price fields; no remembered/guessed prices.
15. **Independent security review — OTHER + COPILOT before deployment:** `docs/security-review/` review pack; professional review required before launch.
16. **Pilot — ME before launch:** two or three clients, measures, feedback, and feature prioritisation.
17. **Private GitHub and secret-history check — ME + COPILOT:** carried forward from the earlier checklist; no secrets in chat and no history rewrite without approval.

At the end of every item, report **GO-LIVE ITEMS STILL OPEN** and remind the owner of the three most important open items. Do not mark planning as operational completion.

**Current addendum progress:** The verbatim addendum, expanded checklist, and this ordered queue are documented. Item 1 is owner-only: the backup check was confirmed by the owner, but no plan name or retention value was recorded and no key or backup setting was touched. Item 2's client/audit/finance export routes and backup routine are implemented locally, and a centralized `/admin/backups` screen has been added. On 2026-12-10, ESLint, standalone TypeScript and the production build passed. The backup documentation was made plan-neutral and no remembered/guessed backup limits remain in the page or routine. The owner declined hosted test activity, so export endpoints were not exercised and Item 2 remains incomplete.

On 2026-12-10, the owner selected staff-wide MFA and admin recovery planning for the next work. Planning documents were created at `docs/STAFF_MFA_AND_ADMIN_RECOVERY_PLAN.md` and `docs/ADMIN_RECOVERY.md`. They describe the existing TOTP behavior, require AAL2 for all five staff roles, preserve clients as optional-MFA accounts, preserve the last-Super-Administrator protections, and define an isolated rollback-only test. No migration, hosted Auth setting, factor, role, or recovery action was changed. Operational Item 4 and Item 5 remain open; implementation starts only after the applicable S1/S2 approvals.

On 2026-12-10, the owner chose safe local work only. A separate-production-project rebuild plan was created at `docs/REBUILD_FROM_SCRATCH.md`. It lists migration order, manual Auth/Storage/email/DNS settings, feature flags and empty-local-database verification steps. No project, DNS, Vercel, Supabase or paid-service change was made.

On 2026-12-10, the owner selected privacy/deletion planning and handbook/training guides. The planning-only privacy inventory and anonymisation design was created at `docs/PRIVACY_AND_DELETION_PLAN.md`, with lawyer and accountant questions. Short guides were created at `docs/handbook/admin.md`, `docs/handbook/accountant.md`, `docs/handbook/agent.md`, and `docs/handbook/client.md`. No application behavior or hosted data changed. Professional legal/accounting review and actual training remain pending.

On 2026-12-10, the owner asked to complete five further planning items. Local documents were created for monitoring ([MONITORING_PLAN.md](./MONITORING_PLAN.md)), costs ([COSTS.md](./COSTS.md)), contract/policy outlines ([CONTRACTS_AND_POLICIES_OUTLINE.md](./CONTRACTS_AND_POLICIES_OUTLINE.md)), independent security review ([security-review/README.md](./security-review/README.md)), and pilot rollout ([PILOT_PLAN.md](./PILOT_PLAN.md)). No monitoring tool, paid service, dependency, legal text, hosted change or pilot fixture was added.

On 2026-12-10, the owner asked to complete the remaining five safe local planning items. Documents were created for staff offboarding/client onboarding, Zoho notification limits, language decision, mobile testing and private-GitHub/secret-history readiness. The owner has not selected another language, so no i18n implementation was started. A local read-only Git check confirmed `.env*` ignore behavior but found no configured Git remote. No account, mailbox, SMTP, Auth, hosted repository, history, DNS or mobile behavior was changed.

On 2026-12-10, the owner requested that the planning documents be visible inside the Workspace rather than only in the repository. Protected staff/client handbook pages and a protected admin Workspace Guides index were added:

- `/admin/guides` lists all 17 go-live items and their current status for administrator accounts.
- `/admin/handbook` provides role-specific admin/accountant/agent guidance for staff accounts.
- `/portal/handbook` provides the client-facing portal guide.
- The admin and portal sidebars now link to these pages.

The routes passed ESLint, standalone TypeScript and a production build. No public website, hosted data, migration or Auth setting was changed. Sensitive planning documents are summarized only in the protected admin guide index rather than exposed to clients.

**Next new-build priority after the Phase 4 first working slice:** Finance screens (dashboard, payments, expenses with receipts, categories, CSV export). The progress log records these screens as already implemented locally; verify/finish them rather than rebuilding.

**Finance follow-up currently awaiting review:** the owner approved local drafts for accountant-only finance access, finance soft-delete/restore, and a rollback-only security test. Drafts are not applied or executed. Pause this work while completing Item 0; do not make hosted changes.

## Phase 4 implementation status (hosted schema applied; local app enabled; browser tests postponed)

- On 2026-12-09, after the owner explicitly approved applying and enabling Phase 4, confirmed the configured hosted Supabase project had the required foundation/client-security tables and helper functions but none of the seven Phase 4 tables. Applied the Phase 4 schema/RLS and catalogue-visibility SQL through the authenticated Supabase SQL Editor. No data fixtures were inserted, and no existing users or business records were modified.
- Read-only hosted structural verification confirmed all seven Phase 4 tables exist with RLS enabled, 21 policies and 14 triggers are present, and the client-usage, admin-rate and work-request-conversion RPCs exist. The hosted authenticated workflows were not exercised because the owner postponed testing.
- The hosted project has no `supabase_migrations.schema_migrations` table, so the SQL Editor application is not represented in a Supabase CLI migration ledger. Reconcile migration tracking before a future CLI migration push; do not rerun the non-idempotent Phase 4 base migration.
- Set `PHASE4_ENABLED=true` in the local ignored `.env.local` for the local app that connects to the configured hosted project. `.env.example` remains `false`; no deployment environment flag was changed.
- On 2026-12-09, isolated Phase 4 validation was rerun successfully: 27/27 authenticated synthetic SQL assertions passed, zero synthetic users/clients/services/projects/tasks/work requests remained, and RLS remained enabled on all seven Phase 4 tables. Repository lint, standalone TypeScript checking, and the production build passed. This SQL validation does not replace the separate authenticated browser/app workflow test.
- On 2026-12-09, authenticated local browser testing passed on an isolated Supabase Docker stack. A synthetic confirmed client signed in, reached `/portal`, saw 1 active service agreement, 1 active project, 1 client-visible task, and 0 open work requests, opened `/portal/projects` and `/portal/services`, and submitted a clearly labeled synthetic work request through `/portal/work-requests`. The test also identified and fixed a missing `await io()` request-time boundary in the portal page. Synthetic Auth/profile/client/project/task/subscription/service/work-request rows were deleted and follow-up counts were zero. No hosted project or real user data was changed.
- Phase 4 was explicitly resumed on 2026-12-08. `PHASE4_ENABLED` is server-side and defaults off; keep it off in any environment connected to hosted Supabase until the owner confirms the Phase 4 migrations are applied.
- Implemented the local Services catalogue, client subscriptions and rate snapshots, staff time-entry workflow, project/task and team-management screens, client My Services/Projects views, client work-request submission, staff request review and atomic request-to-project conversion. The admin overview reports active projects from the database, and the Client Portal overview now reports live counts for active service agreements, active projects, upcoming client-visible tasks and open work requests.
- Client views use company-scoped RLS; clients receive aggregated monthly usage rather than raw time entries or rates, and only client-visible tasks are shown. Project staff lookup is limited to active staff assigned to the client. Work-request conversion is restricted to the checked RPC; authenticated table updates cannot directly set its project link, and converted requests cannot have their status changed.
- Local-only SQL validation: `supabase/tests/phase4_security_local.sql` passed all 27 assertions in temporary in-memory PGlite on 2026-12-09. The test used synthetic fixtures and follow-up cleanup checks found zero synthetic users, clients, services, projects, tasks, and work requests. RLS remained enabled on all seven Phase 4 tables. No hosted database was contacted.
- Application validation after these changes: targeted ESLint, `npx tsc --noEmit`, and `npm run build` passed. The build generated all routes, including the new project, service, and work-request pages; Next.js printed only the existing non-blocking parent-directory lockfile notice.
- The Phase 4 Client Portal overview dashboard follow-up passed targeted ESLint, `npx tsc --noEmit`, and `npm run build` on 2026-12-08. Its cards use RLS-scoped database queries and the existing monthly usage RPC; no mock values or hosted database changes were introduced.
- Added request-time dynamic boundaries to the staff and client layouts and Phase 4 portal pages that read the current month or date, and added an explicit `client_visible = true` filter to the client project-task query. The repository source passed the preceding static validation; no hosted migration or hosted test data was added.
- On 2026-12-08, the Phase 4 migration was applied to the loopback-only Docker Supabase stack and all 26 rollback-only security assertions passed through local `psql`. The Next.js login route also passed an HTTP 200 check against the local stack. No hosted project or hosted migration history was changed.
- Local authenticated workflow testing began on 2026-12-08 using synthetic users and the isolated app on port 3001. A manager could see Client A's project options without Client B's and create a project. Client A subsequently reached the portal overview, which showed one active service, two active projects, one upcoming client-visible task and zero open work requests. An earlier Client A login attempt timed out; the later successful portal view does not establish that the timeout is resolved. Project/task visibility, work-request submission/review/conversion, employee time entry and Client B isolation remain unverified.
- Phase 4 remains **incomplete**: finish the outstanding authenticated workflows with synthetic users in the isolated environment, resolve or characterize the local Auth timeout, and clean up the test data and temporary app copies. No Phase 4 migration has been applied to hosted Supabase; do not use the production project as a test environment.

## Phase 3B plan (approved; implementation in progress)

- Purpose: a simple internal record-keeping and export companion to the company's monthly Excel accounting, not an Excel replacement or full accounting system.
- Access approved: add the `accountant` role in a standalone enum migration. Keep finance permission separate from role, with `view` and `full` levels. Super Administrator has implicit full access; assigning accountant provisions a separate `full` finance grant that the owner can change to `view` or revoke; all other staff, including administrators, require an explicit Super Administrator grant. All finance access requires active profile plus MFA AAL2. Clients receive no company-finance access.
- Approved features: payments received, company expenses, editable expense categories, month dashboard with totals per currency/category, void-with-reason corrections, CSV date-range exports with formula-injection protection, and private receipts. No hard deletes. No invoices/quotations, payroll/salaries, tax, bank accounts, recurring expenses or online payment processing.
- Database workflow: separate, least-privilege migration files; manually apply one at a time only after the complete SQL is shown and approved, and only after the accountant enum migration is committed. Follow every file with a read-only verification query and expected result. The security test uses synthetic fixtures in one transaction ending in `ROLLBACK`.
- Required security assertions: employee, manager without grant, administrator without grant and client cannot read finance rows; accountant receives its approved default grant; view-only cannot write, edit, void or use the protected export-data path; AAL1 cannot read. Test the actual CSV route separately because database policy tests alone do not exercise HTTP behavior.
- Role integration review required before implementation: `current_user_role()`, `is_staff()` and `is_admin()` in the foundation and MFA migrations; `requireRole()`, `requireStaffProfile()`, admin-only guards and `getHomePathForRole()` in `src/lib/auth/guards.ts`; login/MFA/admin role checks; `AppRole`/database enum types; role-change protection in `protect_last_super_admin()` and `prevent_profile_role_change_with_client_links()`; and assignment/client helpers (`user_client_ids()`, `is_assigned_to_client(uuid)`, `ensure_client_user_profile_role()`, `ensure_staff_assignment_profile_roles()`, `ensure_client_staff_manager_role()`, and policies using role checks or `is_staff()`). Keep accountant out of admin privileges and manager/employee assignments. Preserve `is_admin()` as super_admin/admin only; review `is_staff()` consumers rather than widening access automatically. Finance policies must use `has_finance_access(required_level)`. Update `audit_logs_select_admin` or use a separate finance-audit policy so admins without finance access cannot read finance events.
- Owner-approved receipt rules: one current receipt per expense; PDF/JPEG/PNG only; maximum 5 MB enforced by bucket settings and server validation; verify magic bytes, reject empty or mismatched content, sanitize filenames, retain replaced files, never render inline, and use signed URLs expiring within 60 seconds. No `anon` or `authenticated` session may directly read or write receipt objects. Server routes use the caller's session for AAL2 finance checks, audit and metadata; service role is limited to Storage API uploads and signed-URL creation. Audit download requests and denials before issuing a link; fail closed if audit logging fails.
- Owner-approved CSV rules: exclude voided rows by default; offer an “Include voided records” checkbox. Always include record ID and status. Included voids add reason, voided by/at and `counts_in_totals`; keep amounts positive and unchanged, and neutralize formula injection in every text column. Audit actor/time, range, record types and include-voided choice. Dashboard excludes voids and reports separate currency totals.
- Before real finance records are entered, replace the Supabase secret key and confirm backups are available. No key was viewed or changed and no backup status was checked.
- [x] Prepared and shown: `20261208011000_add_accountant_role.sql`. The owner reports it ran successfully and its verification returned one `accountant` row; the assistant did not execute it.
- [x] Prepared and shown: `20261208013500_phase3b_finance_access.sql`. The owner reports it ran successfully and the verification matched expected values, including authenticated delete denied and the stated function-privilege results; the assistant did not execute it or independently verify the hosted schema.
- [x] Permission-foundation security test: the owner reports running `supabase/tests/phase3b_finance_permission_security.sql` and receiving 23 result rows, all `passed = true`. This covers synthetic fixtures, permission helpers, Super Administrator-only operations, grant/change/revoke audit events, and rollback. The assistant did not run it or independently verify the hosted result.
- [x] Finance records schema: the owner reports that an earlier draft of `20261208020500_phase3b_finance_records.sql` was applied in `quozira-workspace`, creating the four finance tables, receipts bucket, and 12 table policies. The assistant did not run or independently verify the migration.
- [x] Finance records repair: the owner reports `20261208030000_phase3b_finance_records_repair.sql` ran with green Success and the corrected verification query returned all 14 columns true. The repair addressed audit snapshots, export audit metadata, and the staff-only receipt-download audit guard. The assistant did not run or independently verify the migration or query.
- [x] Finance-records rollback security test: the owner reports running the revised `supabase/tests/phase3b_finance_records_security.sql` and receiving 13 result rows, all `passed = true`. Coverage includes denied reads, view/full access, voiding and delete protection, payment/expense/category audit snapshots, receipt-download denial, finance client lookup and export audit metadata. The owner also reports a follow-up fixture-count query returned zero for auth, profile, client, membership, detail and assignment fixture categories; the assistant did not run the script or independently verify the hosted results or query.
- [x] Implemented finance app routes locally: dashboard, payments, expenses/receipt upload and download, editable categories, and audited CSV exports. Finance pages and mutations require AAL2 and the database finance helper. The signed-in user client handles finance rows and audit RPCs; the server-only secret client is used only for private Storage upload and short-lived signed download links in the new receipt routes.
- [x] Added a Super Administrator-only accountant invitation screen. It reuses existing Auth users, provisions the accountant role through the guarded `change_staff_role` function, sends an invite/magic link, and supports retrying orphan Auth or pending invited-profile states without creating duplicate Workspace profiles. The invited-accountant list now has a separate **Resend invitation link** action; it checks the invited profile and matching Auth email, applies the invitation rate limit and audit events, and sends a fresh invite/magic link without changing the profile, role, or status. The invite acceptance flow now accepts invited accountant profiles. The owner reports the first link sent from the Workspace page was opened for the first time and submitted once, but displayed the invalid/expired-link message; the cause remains unconfirmed and no retry was performed by the assistant. Hosted invitation/MFA behavior has not been verified; keep the Phase 10 general invitation-recovery item open.
- [x] Fixed staff invitation acceptance: the verified-token handler previously rejected valid pending staff profiles because its role allowlist only included clients and accountants. It now accepts pending admin, manager, employee, accountant, and client profiles while continuing to exclude `super_admin`. Since the failed attempt may have consumed the single-use invite token, resend a fresh invitation after deployment; hosted acceptance still needs owner verification.
- [x] Local verification: targeted ESLint and TypeScript `--noEmit` passed for the dedicated accountant resend action and UI. No SQL test, hosted database, Storage operation, email delivery, or authenticated portal test was run by the assistant.
- Status: the accountant enum, permission foundation, finance records schema, repair, permission-foundation test, and finance-records rollback security test are recorded as successful based on owner reports; the assistant did not independently verify hosted results. The UI still needs authenticated end-to-end testing against the target project, including finance roles and client denial. Phase 3B remains incomplete. The owner directed that receipt object access be server-route-only, with no direct `anon` or `authenticated` Storage access. Do not rerun the full finance-records migration or the repair migration.

### Product roadmap (documentation only)

- Version 1: clients and portal, simple finance record-keeping, and messaging with clients.
- Version 2: projects, hours tracking, tickets and website chat connection.
- Later only if needed: invoices, salaries and staff records (each sensitive and separately permissioned), equipment, sales pipeline and company documents.
- This roadmap does not authorize implementation. The detailed phase plan must keep client messaging in Version 1 and tickets/website chat in Version 2.

## Invitation access decision (2026-12-07)

- Invited and suspended client profiles must see zero rows from `clients`, `client_users`, `client_staff_details`, and `staff_assignments`. Only an active client can read its own company and membership rows.
- The pending invited-client membership policy migration was removed from `supabase/migrations`; it was never applied. The existing active-only RLS policy remains unchanged.
- Invitation acceptance verifies a one-time Supabase invitation token, requires a confirmed matching email and client profile in `invited` state, sets the password, and activates only that profile server-side. Activation errors return a clear message; the profile remains unavailable if activation does not succeed.
- Password recovery does not accept or activate invited client profiles. Invitees must use the invitation acceptance flow.
- The revised 16-check SQL test covers invited and suspended no-row access plus exact active-client visibility. The owner reports all 16 hosted checks returned true and no leftover test users remained. No local database test was run by the assistant.
- Targeted ESLint for the invitation and password-reset actions and the standalone TypeScript check passed. No database was accessed or changed.

## Phase 3 completion results

- [x] Hosted rollback-only isolation test: the owner reports all 16 checks passed. The owner also previously reported a post-rollback query found no test fixtures left by that SQL test. No invited-client policy migration was applied.
- [x] Controlled hosted invitation: the owner reports the test client received the invitation, set a password in a separate browser, reached the Client Portal, and was denied access to `/admin`.
- [x] Activation and audit: the owner reports the client profile is Active and the audit log contains `auth.invite_accepted`.
- [x] The 16-check result includes the revised invited/suspended/active visibility assertions and administrator AAL1/AAL2 checks. Results are owner-reported; they were not independently reproduced by the assistant.
- [x] Corrected the admin overview's stale Clients placeholder to show the live client-company count from the Phase 3 `clients` table. Active projects, tickets, and invoices remain unavailable until their respective modules exist.
- No real client records, credentials, mailbox addresses, invitation links, or tokens are recorded here. Phase 3 is complete on the evidence reported by the owner; Phase 10 readiness checks remain open.

## Test-account cleanup (pending; admin UI only)

- The owner reports three test users are still Invited and one is Suspended. No cleanup action has been performed by the assistant.
- After confirming these four are test-only accounts, open **Admin → Clients → the test company → Client users**. For each of the three Invited test users, use **Cancel invitation** and confirm. This changes the Workspace profile status to Suspended and records an audit event; it does not delete the Auth user, profile, or membership.
- Leave the already-Suspended test user Suspended. Verify all four display Suspended afterward. Do not delete users in the Supabase Dashboard or remove records with ad-hoc SQL. Cancellation/suspension blocks Workspace access while retaining audit history.

## Invitation recovery fix (2026-12-07)

- Based on the owner's reported failure, the invite callback was changed from token verification during HTTP GET to an explicit acceptance form. GET now renders the form only; a form POST verifies the exact `invite` or `magiclink` token type, sets the password, and activates only the matching invited client profile.
- The token verification and password update use a server-only Supabase client with in-memory auth state, not browser cookies. Opening an invite or resending a link therefore should not replace an administrator's browser session.
- The legacy `/accept-invite` session-only activation action was removed so a recovery-link session cannot activate an invited client. The password-reset flow remains separate and does not activate invited clients.
- For an already-confirmed invited Auth user, admin resend now requests a magic link with `shouldCreateUser: false`, rather than a password-recovery link. It reuses the existing Auth account and does not create another Workspace profile or membership.
- Targeted ESLint, standalone TypeScript validation, and the production build passed. The first build exposed a Next.js prerendering constraint for `searchParams`; the page was placed behind Suspense and the build then passed. Both invite and resend redirect URLs include their exact `type` query parameter (`invite` or `magiclink`) so email templates can append `token_hash` with `&`. The owner now reports that hosted invitation acceptance passed. The assistant did not inspect the hosted templates or independently reproduce the flow. No SQL or hosted settings were changed by the assistant.

## Phase 3 final assessment (2026-12-07)

### Recorded test results

- A prior Phase 3 schema/security and 14-check isolation run passed in temporary in-memory PGlite using synthetic fixtures only. That historical run included the invited-client membership policy now rejected below; it does not validate the revised 16-check test. No Supabase endpoint or live data was used.
- The revised rollback-only `supabase/tests/phase3_client_isolation.sql` checks that invited and suspended clients see no client or staff rows and that an activated client sees exactly its own company and membership. The owner reports the hosted run passed all 16 checks; no local run was performed for this update.
- Current source validation: `npm run lint -- src/app/accept-invite/actions.ts src/app/reset-password/actions.ts` and `.\node_modules\.bin\tsc.cmd --noEmit` passed.
- Verified post-rollback cleanup: fixture counts were zero in Auth users, profiles, clients, memberships, client staff details and staff assignments; both test temporary tables were absent; RLS remained enabled on all four Phase 3 tables.
- Reran `npm run lint` and `.\node_modules\.bin\tsc.cmd --noEmit`; both passed. The production build and earlier route smoke checks are also recorded below.
- The Phase 3 application paths are implemented: admin client/company management; server-side client invitations, resends, cancellation and suspension; invite acceptance/password setup; and the company-scoped client portal/account. Owner-confirmed SMTP provider test delivery is recorded below, but it is not evidence that the Workspace invitation flow succeeds.

### Follow-up after Phase 3

- No Phase 3 validation gates remain according to the owner's reported hosted results. The invited-client policy migration was rejected and removed from `supabase/migrations`; it was not applied to either Supabase project.
- The owner reports three test users remain Invited and one is Suspended. Use the admin-screen-only cleanup steps above; no records have been deleted.
- Reliability and operational hardening still open before production use is tracked under **Phase 10: Security, deployment and production readiness** below.
- The assistant did not independently inspect the hosted database or Auth settings. No additional SQL, migrations, or hosted changes are authorized by this progress update.

### Hosted-validation safety assessment and approval gate

- The earlier safety assessment found no dedicated staging target; a rollback-only test can still create temporary Auth/application rows and acquire locks while it runs.
- The owner subsequently reported running the rollback-only test against a hosted target: all 16 checks returned true, and a follow-up query found no leftover test users. The report did not identify the project; the assistant did not connect to or independently inspect the hosted database.
- **Conditional safe approach:** Supabase Branching can provide a separate database/API environment under a selected existing project. Supabase documents branches as separate environments with separate API credentials and no production data or storage by default; settings are copied, while Auth/SMTP secrets are placeholders. See [Supabase Branching](https://supabase.com/docs/guides/deployment/branching). The owner approved branch setup only, but the Workspace organization is on the Free plan and its Dashboard requires an upgrade to Pro to create a branch.
- The Dashboard's create-branch dialog states that branch compute costs `$0.01344 per hour` for as long as the branch exists, excluding applicable taxes; it also displays an Upgrade to Pro prompt. No upgrade or branch creation was authorized or performed. The branch setup is therefore blocked pending the owner's decision on the plan upgrade and ongoing cost.
- If an isolated branch is later approved, verify its distinct endpoint/credentials, exclusion of production data/storage, and absence of production SMTP credentials; do not merge it into the live project for testing. Use only a controlled test mailbox or mail sink. Dashboard-created branches derive schema from the source project's migration history; because some migrations were applied manually, verify the branch schema/history before applying the reviewed migration sequence there.
- **No branch has been created and the assistant has made no hosted database changes.** The owner-reported rollback test does not designate a reusable staging target or authorize further database changes, migrations, or SQL execution.
- The hosted SQL and application results are recorded as owner-reported; Phase 3 is complete on that basis. The assistant did not inspect or change either live project. Do not treat either live project as staging.

### No-cost local validation alternatives (2026-12-07)

- The existing temporary in-memory PGlite harness is the safest no-cost option currently available. It applies the checked-in migrations to an isolated database, uses synthetic fixtures and mocked Supabase Auth helpers, and has passed the full 14-assertion test with complete rollback cleanup. It does not read or copy Workspace data.
- This machine has no `psql`, PostgreSQL server, Supabase CLI, Docker executable/service, or `supabase/config.toml`. No tools were installed and no local database services were started.
- A full Supabase local stack is a possible future option: the official CLI runs local Postgres, Auth, API and related services in Docker and includes a local mail-testing service. It could exercise invite callbacks and application integration using synthetic users and local-only credentials, without contacting Workspace. It requires Docker and local CLI/config setup, which have not been approved or performed. See [Supabase CLI local development](https://supabase.com/docs/guides/local-development/cli/getting-started).
- A standalone local PostgreSQL instance could run the migrations and SQL assertions with synthetic fixtures, but without the Supabase local stack it would still need mocked `auth.uid()`/JWT helpers and would not test Supabase Auth, the REST API or email behavior. A schema-only reconstruction from checked-in migrations is safer than copying any production rows.
- The Workspace Dashboard shows **“No migrations”** in its migration status. Therefore, a Dashboard-created branch cannot be assumed to reproduce the manually applied Workspace schema from migration history; branch schema reconciliation would be required even if a paid branch were approved.
- Neither PGlite nor a local Supabase stack can prove the live Workspace project's deployed schema/policies, hosted Auth configuration, redirect allowlist, SMTP delivery, or client isolation. The owner has now reported successful hosted validation for Phase 3; the assistant did not independently reproduce it or make hosted changes.

## Client Portal Experience Review (2026-12-07)

Static source review only. No authenticated browser session, live email flow, Supabase connection, or database operation was used. No application behavior was changed during this review.

| Priority | Finding | Evidence and impact |
|---|---|---|
| P1 | Most planned client-facing modules are absent. | Portal navigation currently exposes Overview and Account. Services/projects are explicitly unavailable; work requests, support tickets/messaging, documents, invoices/payments, and notifications have no client pages yet. These depend on later product phases and should not be represented with fabricated live data. |
| P1 | Invitation onboarding lacks company context and a guided recovery path. | The acceptance page identifies the invited account by email but does not show the company it is joining. Expired, used, or otherwise invalid links share one generic error page; it links to sign-in/password reset but gives no direct support contact. The owner later reported a successful hosted delivery and acceptance; recovery/reconciliation for failed or expired invitations remains a Phase 10 item. |
| P2 | Account self-service is limited. | Clients can edit their name and phone; sign-in email and company details are read-only. The account page links to password reset and optional authenticator setup but does not show the current MFA state or account recovery options. Confirm whether email changes and MFA management are intended before expanding scope. |
| P2 | Loading and error handling is inconsistent. | Portal pages use inline Suspense text; the overview’s mislabeled “Loading account...” fallback was corrected to “Loading client overview...” in the follow-up. Missing membership/company rows call `notFound()`, while query errors throw; there are no app-level `loading.tsx`, `error.tsx`, or `not-found.tsx` files, so these failures lack tailored guidance/retry UI. Action forms provide pending labels and accessible status/error messages; password-reset success is generic. |
| P2 | Accessibility has good foundations but needed consistent navigation aids. | Forms generally have labels, field-error descriptions, and `status`/`alert` announcements. The follow-up added a portal skip-to-main link and standardized focus styles and 44px controls on the reviewed portal, invitation, login, recovery, and client-invite UI. A full manual accessibility audit was not performed. |
| P3 | Responsive behavior needs browser verification. | Source uses responsive grids, max-width forms, and wrapping navigation, with no confirmed overflow defect from static inspection. The follow-up adjusted narrow-screen card padding and control sizes. No authenticated small-screen browser review was performed. |

**Approved follow-up task:** a UI-only onboarding/accessibility consistency pass for invitation acceptance, link-unavailable, account, login, and recovery screens.

**Follow-up completed (2026-12-07):** Added consistent form feedback roles, pending/busy announcements, 44px touch targets, visible focus styles, responsive auth-card padding, a portal skip-to-main link, and clearer invitation/link-error guidance. Existing server actions, authentication guards, data queries, database configuration, and RLS were not changed. Synthetic rendering checks passed for feedback success, error, and empty states; `npm run lint` and `.\node_modules\.bin\tsc.cmd --noEmit` passed. No authenticated browser flow or Supabase project was used for this UI follow-up. Hosted validation later passed according to the owner's report recorded above; Phase 3 is complete on that basis.

## Client Portal Module Plan (Phase 4; local implementation approved)

The owner explicitly approved continuing Phase 4 locally. Existing Phase 4 schema and RLS work remains local, and the migration must not be applied to a hosted project without separate approval. No hosted database, Supabase setting or production record has been changed for Phase 4.

### Existing architecture and dependencies

- Portal routes live under `src/app/portal`; the layout calls `requireClientProfile()`. Server pages use `createSupabaseServerClient()` and derive the company from the signed-in profile's `client_users` membership.
- `profiles`, `clients`, `client_staff_details`, `client_users`, and `staff_assignments` exist in migrations and generated application types. The portal currently reads company/profile/membership data and lets a client update their own name and phone.
- Existing access helpers include `user_client_ids()` and assignment checks. Future client data must be scoped by the authenticated user's active client membership and RLS, not a browser-supplied company identifier. Keep internal-only data hidden.
- `src/lib/supabase/database.types.ts` is the typed query contract; new tables require matching type updates and server-side query helpers. Existing server components/actions and RLS remain the authorization pattern.
- The Phase 4 feature tables have a local migration and matching application types. The migration has not been applied to either hosted Supabase project. No invited-client RLS expansion is planned; invited and suspended clients remain unable to read Phase 4 rows.

### Phase 4 implementation checkpoint

- Added `20261207233000_phase4_services_work.sql` for services, subscriptions, time entries, projects, project members, tasks, and work requests, with tenant-scoped RLS, assignment integrity checks, and no `service_role` table grants or `DELETE` grants.
- Client-facing subscription/service reads exclude hourly rates. Rate-card RPCs require an AAL2 administrator; clients receive only their own monthly usage aggregate, not raw time-entry rows.
- Added `phase4_security_local.sql`, guarded by a local-only session setting. It uses synthetic `.invalid` users and rollback-only fixtures.
- The migration and test passed in temporary in-memory PGlite: all 21 assertions passed. No hosted database or Supabase setting was accessed; no production data or prices were inserted.
- Added an AAL2-admin-only Services catalogue at `/admin/services` with validated create/update actions, approved-rate entry, service activation, and audit events. It reads service rates only through the protected admin rate-card RPC; client and employee views do not receive rates. The navigation link is limited to admin and super-admin roles.
- Services catalogue ESLint, TypeScript checking, and the production build passed. No authenticated browser workflow or hosted Supabase project was used to test this UI.
- Added an AAL2-admin-only subscription screen at `/admin/subscriptions`. It creates agreements only for active client companies and active services with an approved non-zero rate, snapshots the current catalogue rate, and supports audited edits to hours, effective dates, status and the approved rate snapshot. The displayed monthly value is an estimate only; no invoice or charge is created.
- Targeted ESLint, standalone TypeScript checking and the Next.js production build passed for the subscription UI. No authenticated browser workflow, SQL test, hosted database, or email operation was performed for this slice.
- Added `/admin/time-entries` for staff time logging. Managers and employees can record their own hours against an active assigned-client subscription, optionally selecting a project; the server validates subscription dates and project/client matching, derives the employee from the session, and audits each entry without copying free-text descriptions into the audit payload. Staff see only rows allowed by RLS; hourly rates are not queried. Administrators may review visible entries but cannot create entries through this screen.
- Targeted ESLint, standalone TypeScript checking and the Next.js production build passed for subscriptions and time entries. No authenticated browser workflow, SQL test, hosted database, or email operation was performed for these UI slices.
- The Phase 4 local feature implementation is in place: project/task management, client My Services/Projects pages and usage summaries, work-request conversion, and the Client Portal dashboard aggregates. Phase 4 is still incomplete because authenticated staff/client workflows have not been manually tested. The Phase 4 migration remains local and must not be applied to a hosted project without separate owner approval.

### 1. Dashboard

- **Purpose:** A company-scoped landing page that helps a client understand service usage and current work.
- **Required functionality:** Summary links/cards for active services and monthly hours, active projects and client-visible upcoming tasks, unread messages, open support tickets, and (when implemented) invoice balance/status. Show truthful empty or unavailable states; never invent metrics.
- **Existing dependencies:** Protected portal layout, active client profile, membership-derived company scope, current overview/account links. The admin dashboard pattern already uses real server-side counts and labels unbuilt modules unavailable.
- **Database requirements:** No dashboard-specific base table is initially required. Aggregates depend on the source tables below (`client_subscriptions`, `time_entries`, `projects`, `tasks`, `messages`/`conversations`, `tickets`, and later `invoices`). Decide between RLS-protected queries and a narrowly scoped aggregate view/RPC only after schema and query-volume review.

### 2. My Services

- **Purpose:** Let clients understand what they subscribe to and how much of their purchased service capacity has been used.
- **Required functionality:** List active/past subscriptions and service descriptions; show status, effective dates, monthly purchased hours, hours used for a selected month, remaining hours, and agreed rate/cost only if those values are approved for client visibility.
- **Existing dependencies:** Existing client/company membership and staff admin UI patterns. The admin Services catalogue, subscription management and staff time-entry workflow are implemented locally; the client usage RPC returns only the signed-in company's aggregates and excludes rates.
- **Database requirements:** New `services`, `client_subscriptions`, and `time_entries` tables from the spec, with foreign keys, date/status/hour constraints, indexes, timestamps, and RLS limited to the client's own company. Usage must be aggregated by subscription and period without exposing other clients' entries.

### 3. Projects

- **Purpose:** Show client-visible project progress and the work relevant to that client.
- **Required functionality:** List projects by status, show progress/start/due dates, provide project detail and only explicitly client-visible tasks/deliverables, with clear empty and completed states.
- **Existing dependencies:** Existing client membership and staff assignment model. Staff project, team, task, deadline and progress-management screens and client-scoped project/task reads are implemented locally; authenticated workflow testing remains open.
- **Database requirements:** New `projects`, `project_members`, and `tasks` tables from the spec. RLS must scope projects to the client's company and tasks to `client_visible = true`; internal tasks and staff-only details must remain unavailable. Add indexes for client/project/status/visibility/date filters.

### 4. Messages

- **Purpose:** Give a client a private conversation with Quozira staff, distinct from formal support tickets.
- **Required functionality:** Conversation list and history, send/read messages, unread indicators, attachment display, conversation status, and appropriate empty/offline states. Notifications and real-time updates should only be claimed when configured and tested.
- **Existing dependencies:** No workspace message UI/schema exists. On 2026-12-09, the owner selected Option A: keep the website chat project separate and access it server-side only. Provide the existing chat schema and `/api/chat` behavior before implementation.
- **Database requirements:** Depending on that decision, use or migrate the spec's `conversations`, `messages`, and `message_attachments` model (and document storage). RLS must restrict clients to their own company's conversations and messages; clients may create only their own sender records. For a separate project, all privileged access must remain server-side; never expose service credentials in the browser.

### 5. My Account

- **Purpose:** Let a client review and maintain their own identity and sign-in security.
- **Required functionality:** Existing name/phone editing, company detail view, password reset link, optional authenticator setup, and sign-out are present. Follow-up may add clearer MFA state/recovery guidance; self-service email changes should be treated as a separate requirement and confirmed before design.
- **Existing dependencies:** This is the most complete module: `profiles`, `client_users`, and `clients`; `requireClientProfile()`, server Supabase client, profile server action, audit event, and existing Auth reset/MFA routes.
- **Database requirements:** No new table is needed for current profile/security functions. Keep profile updates limited to the client's own permitted fields and preserve existing RLS/auditing. Notification preferences, if added later, would depend on the Phase 6 preferences schema.

### 6. Support

- **Purpose:** Provide a trackable channel for clients to report and follow operational issues.
- **Required functionality:** Create tickets, list/detail views, categories/priorities/status, client-visible replies, attachment links, and status history; distinguish ticket handling from real-time general messaging.
- **Existing dependencies:** Ticket submission/replies, staff triage and assignment, internal notes, status history and dashboard counts are implemented; the base ticket schema is applied. Private attachment code is implemented but awaits its additive migration and flag. Client Messages integration code is implemented against the separate website chat project and awaits server-only credentials/configuration. Notifications can be integrated after Phase 6. The owner requested no tests and will perform workflow testing.
- **Database requirements:** New `tickets` and `ticket_comments` tables from the spec, with client ownership, creator, status, priority, assignment, and timestamps; use `documents`/storage for attachments if approved. RLS must restrict clients to their own company's tickets and explicitly exclude comments where `is_internal = true`; clients must not set staff-only assignment/status fields.

### Suggested dependency order

1. Keep My Account as the existing baseline and finish any approved UI-only gaps.
2. [x] Local Phase 4 schema/RLS foundation, admin Services catalogue and subscriptions, staff time-entry workflow, project/task management, client service/project views, work requests and portal dashboard. The 27-assertion synthetic database test and static checks passed. [Postponed per owner request] Complete the remaining authenticated staff/client workflow testing with synthetic accounts in an isolated environment. Keep the migration off hosted projects until separately approved.
3. [~] Support schema/RLS and initial workflows are implemented. Apply the separate attachment migration only after review, configure the separate chat project server credentials before enabling Messages, and leave all workflow testing to the owner.
4. [x] Resolve the Phase 5 chat-project decision: keep the existing project separate and access it server-side. Obtain the existing schema and `/api/chat` behavior before designing Messages or enabling Realtime.
5. Build Dashboard summaries after source modules exist. Add invoice/balance summaries only after the Phase 7 accounting tables are approved and available.

Every new schema/policy requires a reviewed migration and isolated RLS tests before any explicitly approved hosted validation. No mock records belong in the real portal. Phase 3B plan is approved; its standalone enum, permission/helper migrations, finance-records schema and repair, and both SQL security tests are recorded as successful according to owner reports. Authenticated finance app testing remains outstanding. Phase 4 hosted schema and local-app enablement are complete; the remaining authenticated browser workflows are postponed. Phase 3 is complete based on owner-reported hosted validation.

## Completed

- Inspected the repository. It is a Next.js 16.5.0 App Router starter with the app in `src/app`, TypeScript strict mode enabled, Tailwind CSS 4.3.3, and no existing Supabase integration.
- Saved the approved project instructions in `docs/QUOZIRA_WORKSPACE_SPEC.md`, excluding the one-time task and documenting the actual `src/app` location.
- Installed the approved Supabase, Zod, React Hook Form and Lucide packages.
- Confirmed `npm ls --depth=0` resolves the installed dependencies and `npm run lint` passes.
- Read the installed Next.js 16 authentication and Proxy guides and the Supabase SSR client/key documentation. Next.js 16 uses `src/proxy.ts`; Proxy checks are only an early redirect/session-refresh layer, not authorization.
- Added `.env.example` with variable names only and allowed it to be committed while keeping real `.env*` files ignored.
- Added this progress log and an initial permissions matrix.
- Wrote and statically reviewed the Phase 1 foundation migration. It explicitly enables RLS, revokes default/public access, and grants only the required operations.
- Added a follow-up migration requiring Supabase AAL2 for administrator access through the `is_admin()` and `is_staff()` RLS helpers; the owner applied it and verified its definitions and grants.
- Configured Supabase Auth to disable public sign-ups and require email confirmation; the owner confirmed the settings were saved on `2026-12-07`.
- Confirmed Supabase URL Configuration currently uses `http://localhost:3000` as the Site URL and `http://localhost:3000/**` as the redirect URL; both remain unchanged for local development.
- Verified the Zoho mailbox's account-specific outgoing SMTP details are `smtp.zoho.eu` with port `465` and SSL, matching the current Supabase SMTP host and port.
- The owner confirmed Supabase delivered a test invitation email to their mailbox; SMTP test delivery succeeded on `2026-12-07`.
- The owner confirmed `20261207000200_require_mfa_for_admin_access.sql` ran successfully. The verification query returned both helpers; `is_admin()` includes the AAL2 requirement, and only `authenticated` can execute `is_admin()` and `is_staff()`.
- Historical result: the Phase 3 migrations and prior 14-assertion RLS test passed in temporary in-memory PGlite with synthetic fixtures and mocked Auth helpers. That version included the invited-membership policy now rejected. Its cleanup reported zero fixture rows, absent test temp tables, and RLS enabled on all four Phase 3 tables; it does not validate the revised 16-check test or hosted Supabase.
- Added server-side role guards that require AAL2 for `admin` and `super_admin` routes.
- Added an invitation-only email/password login flow, active-profile checks, and successful-login audit events.
- Added a password reset request and recovery callback using Supabase's PKCE code exchange, plus a protected password update that validates the session, records an audit event, and signs out all sessions after success.
- Added an invitation token callback using Supabase's invite token hash flow (invite links do not support PKCE). Acceptance requires an existing invited profile tied to the verified Auth user; it sets only the password and profile status, preserves the database role, and records an audit event.
- Extended `src/proxy.ts` session refresh and unauthenticated redirects to cover the password reset and invitation acceptance pages. Both pages and their actions also perform server-side authentication/profile checks.
- Added TOTP enrollment and challenge routes for administrators. Enrollment displays an encoded SVG QR code and the setup key as text for manual entry into a desktop authenticator. Before creating a new factor, the server rechecks and removes only the signed-in user's unverified TOTP factors; verified factors are preserved. The secret is not logged or written to audit events.
- Limited Proxy session checks to staff, portal, MFA, password-reset, and invitation-acceptance routes; public login and callback-error pages do not initialize Supabase just to render.
- Added role-protected staff and client entry pages so login destinations are testable. The staff entry page has since expanded into the Phase 2 admin overview; the client portal remains a protected shell.
- Added the one-time Super Administrator bootstrap script. It uses the existing Auth account, verifies its email is confirmed, refuses to proceed if a Workspace profile or any Super Administrator already exists, and records the bootstrap event. It does not create Auth users.
- Added the responsive staff workspace shell and admin overview. It uses database counts for existing profile and audit data, and labels future client, project, ticket and invoice metrics as unavailable rather than inventing values.
- Added the admin-only workspace settings form for company, support, email-address and invoice-default details. Server-side Zod validation, database RLS and an audit event protect updates. Configured addresses are not treated as an email integration.
- Added the read-only, admin-only audit log viewer with action search, pagination and timestamps formatted in the browser's timezone.
- Reused the existing admin-only RLS policies for `workspace_settings` and `audit_logs`; no Phase 2 database migration was needed.
- After local environment preflight and separate owner confirmation, ran the one-time bootstrap on `2026-12-07`. It verified the existing Auth user's email confirmation, created the active `super_admin` profile, and wrote the bootstrap audit event. No credentials were displayed or recorded.
- The owner reports Phase 2 is complete and tested, including Super Administrator login with MFA.

## Decisions

- Keep the existing `src/app` structure; do not move the application into a root-level `app` folder.
- Use `src/proxy.ts` for Next.js 16 request interception.
- Use Supabase's current `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the public key and `SUPABASE_SECRET_KEY` only in server-only code.
- Use Supabase RLS and server-side authorization as the security boundary. Proxy is not an authorization substitute.
- Do not add real credentials, prices, sample client records, email sending or payment processing.

## Phase 10: Security, deployment and production readiness (open)

- [ ] Make invitation provisioning recover safely from partial failures, including orphan Auth users and profiles without memberships; provide a safe, idempotent retry/reconciliation path without ad-hoc SQL or Dashboard user deletion.
- [ ] Test password recovery end to end for active accounts and confirm recovery links never activate invited or suspended clients.
- [ ] Verify and tune rate limits for login, MFA, password recovery, and invitation/resend actions; test expected lockout and retry behavior.
- [ ] Implement and test an owner-controlled, audited administrator two-factor recovery procedure that removes only the verified lost factor and never disables the database AAL2 requirement.
- [ ] Review RLS and grants for every table and prove the access rules with tests; preserve migrations and reconcile hosted migration history before using migration automation.
- [ ] Before production deployment, set the production Site URL and exact redirect allowlist, verify email templates/SMTP, and check that production secrets are server-only.
- [ ] Before any real finance data is entered, replace the current Supabase secret key and confirm that backups are available and usable.
- [ ] Complete production safeguards: dependency/security review, security headers, upload-abuse protections when uploads exist, error monitoring, health checks, and a tested backup/restore plan.
- [ ] Verify logout, invitation cancellation/suspension, and their audit outcomes through the application.

## Phase 3 status

- **COMPLETE based on owner-reported hosted results (2026-12-07).** The owner reports the corrected rollback-only isolation script passed all 16 checks and the controlled invitee successfully set a password, entered the Client Portal, was denied `/admin`, and was activated with an `auth.invite_accepted` audit event. The assistant did not independently reproduce these results.
- The original 13-check rollback-only isolation test passed. A later hosted 14-check run stopped at an assertion that expected invited-client membership visibility. The historical 14-check PGlite run included the now-rejected policy and does not establish the revised 16-check result.
- Both existing Supabase projects are active; neither is designated as a reusable staging environment. No invited-client migration was applied. The assistant did not connect to the hosted database for this update.
- The owner confirmed the original foundation and administrator-MFA migrations were manually applied on `2026-12-07`. The invited-client membership migration was never applied and has been removed from the migration directory.
- The owner confirmed verification matched the expected result: RLS is enabled on all four tables; `anon` has no access; no role has `DELETE`; `service_role` has `INSERT` only on `clients` and `client_users`; policy counts are 2 for `client_staff_details` and 3 each for `client_users`, `clients` and `staff_assignments`.
- Added the admin client-company list with escaped name search, status filtering, pagination and an empty state; admin-only create/edit forms; and staff-readable company detail pages. Company status and account-manager fields remain staff-only.
- Added server-only client invitation, resend, cancellation and suspension actions. New invitations always create the `client` database role; existing Workspace email addresses are rejected, and invitations/account changes write audit events. Invite actions are rate-limited using recent audit records.
- Invitation acceptance activates the authenticated invitee only after confirmed email and successful password setup. Password-reset links cannot activate a still-invited client; the invitee must use the invitation acceptance flow.
- Added the client portal layout, company-scoped overview and account page. Clients can see their own company and update only their own name and phone number; company details are read-only to clients. Portal profile edits are audited.
- Polished the client portal overview and navigation for usability: the greeting identifies the client company, future service/project modules are clearly marked unavailable rather than shown as mock metrics, internal role text is omitted from the client-facing header, and navigation/actions have 44px minimum touch targets and visible keyboard focus. Existing client guards, data reads, account actions and sign-out behavior are preserved.
- Added optional client TOTP setup and login challenge support. Administrator MFA and the database AAL2 requirement remain mandatory and unchanged. Client MFA recovery is not self-service.
- Removed the Docker-dependent local seed and isolation commands at the owner's request; this machine has exactly 8 GB RAM and the owner prefers not to install Docker or the Supabase CLI. Revisit Docker if the owner's hardware or team changes.
- The owner ran `supabase/tests/phase3_client_isolation.sql` in the SQL Editor on `2026-12-07`. All eight checks returned `passed = true`, and a follow-up count found no leftover fake rows. The test used one transaction ending in `ROLLBACK`; no fake data was retained.
- The isolation test covered Client A/B boundaries and assigned/unassigned employee visibility; it did not separately exercise manager/admin RLS behavior or authenticated application routes.
- Expanded the rollback-only SQL test with manager assignment, unassigned manager, account-manager, and admin AAL1/AAL2 checks. Its first run failed with PostgreSQL `42P01` while a PL/pgSQL block read `pg_temp.phase3_fixture_ids`, a session-local fixture table declared `ON COMMIT DROP`. Consolidated the role assertions into one block, loading the fixture row once, and moved that block directly after `SET LOCAL ROLE authenticated`. The owner subsequently ran the corrected `supabase/tests/phase3_client_isolation.sql` on `2026-12-07` and supplied the complete result set: all 13 assertions returned `passed = true`. The script ends with `ROLLBACK`; no separate post-run fixture count was supplied for this run. No schema, policy, permission, or application code changed.
- This rollback-only SQL test does not use a Supabase URL or service key, so the local URL refusal guard is no longer applicable. No fake records are written by any application seed script.
- Authenticated admin access to `/admin/clients` was confirmed by the owner. Earlier invitation links were reported unavailable and a password-reset link correctly refused to activate the pending client. The owner subsequently reported success using the revised flow; the link-scanner explanation for the earlier failure remains unconfirmed.
- The previous callback verified invite tokens on GET and wrote the invitee session into browser cookies; the previous acceptance action could activate any invited session, regardless of which Auth link created it. The revised code verifies invite/magiclink tokens only on an explicit password-form submission, uses non-persistent server-side Auth state, and removes the legacy session-only activation action. Password-recovery links remain unable to activate an invited profile.
- The owner reports successful Workspace invitation delivery and acceptance, company-scoped portal access, denial of `/admin`, and an `auth.invite_accepted` audit record. Logout and invitation cancellation/suspension behavior remain in the Phase 10 follow-up checklist. No hosted database changes were made by the assistant; the pending invited-client policy migration remains unapplied.

## Deployment checklist (deferred)

- Change the Supabase Site URL from `http://localhost:3000` to `https://workspace.quozira.com` during deployment.
- The current verified Workspace host is `https://original-quozira-workspace.vercel.app`. The owner reports adding `https://original-quozira-workspace.vercel.app/**` to Supabase Auth Redirect URLs on 2026-12-11; the assistant did not independently verify the dashboard. Do not change the Supabase Site URL solely to make these explicit redirects work.
- Add a Vercel preview redirect pattern only after the actual Vercel project host is known; keep the pattern limited to this project.

## Manual migration application log

- `20261207000100_foundation.sql` — manually applied in the Supabase Dashboard SQL Editor; the owner reported a green Success result, confirmed at `2026-12-07 04:58:44 UTC`.
- `20261207000200_require_mfa_for_admin_access.sql` — manually applied in the Supabase Dashboard SQL Editor; the owner reported green Success and verified function definitions and execute grants on `2026-12-07`.
- RLS verification query — owner reported all public tables returned `rowsecurity = true` on `2026-12-07`.
- The CLI migration history has not been recorded. No CLI setup is planned now; reconcile migration history if a CLI is introduced later.

## Known issues and limitations

- `.env.local` is ignored by Git and contains the locally configured Supabase URL/key, secret key, site URL and Super Administrator email. A non-printing check confirmed the server and public Supabase URLs match. Never display or share credential values.
- Neither `psql` nor the Supabase CLI is installed in this workspace. A historical Phase 3 test was run locally with temporary in-memory PGlite. The owner reports the revised 16-check test passed on a hosted target; the assistant did not independently execute it. No invited-client migration was applied, and the CLI migration history is not yet recorded.
- Supabase Custom SMTP is enabled with the Zoho-verified host/port `smtp.zoho.eu:465` (SSL), and the owner confirmed receiving a test invitation email. Workspace invitation/resend attempts were delivered but acceptance failed; the revised local code passes ESLint, TypeScript, and production build checks but still requires email-template verification and one controlled hosted acceptance test.
- The owner created an Auth user manually in the Supabase Dashboard. The approved bootstrap has now assigned the active `super_admin` profile and logged the operation; do not manually elevate this user in the database.
- The owner confirmed `james@quozira.com` was created with “Auto Confirm User” enabled. The bootstrap independently checked for a non-null `email_confirmed_at` before creating the Super Administrator profile.
- Invitation acceptance and server-only client/staff invitation flows are implemented. Provisioning creates the role-scoped profile before sending an invite, with the Auth redirect target `/auth/invite/confirm`; acceptance preserves the assigned role and excludes `super_admin`. Users cannot create profiles or choose their own roles through this flow.
- Password reset and invite callbacks need the app's local redirect URL (`http://localhost:3000`) in `NEXT_PUBLIC_SITE_URL`; the current Supabase redirect allowlist already covers local routes. The owner reports that the production Workspace redirect allowlist was added on 2026-12-11; the assistant did not verify it directly. Do not change the Supabase Site URL.
- Static checks confirmed that every table created by the migration has an explicit RLS statement, no `GRANT` targets `anon`, and no broad `GRANT ALL` is present.
- The Dashboard RLS verification query returned `true` for every public table.
- Per the owner's review request, the migration now grants `service_role` schema usage, `profiles` select/insert/update, and `audit_logs` select/insert only. It grants no `service_role` access to `workspace_settings`; admins use their authenticated session and the admin RLS policies there.
- The dependency install reported peer-dependency warnings because existing ESLint 10 is newer than the ESLint plugin peer ranges declared by the starter's Next.js ESLint configuration. The existing lint command still passes. Do not change this unless it blocks a Phase 1 quality gate.
- The company logo and brand colours have not yet been provided.
- Supabase recovery codes are not publicly available for this project. If the Super Administrator loses the authenticator, verify identity through the Supabase project-owner account, then use an authorized, audited server-side `auth.admin.mfa.deleteFactor` recovery operation to remove only the lost factor. Supabase logs out active sessions when an admin deletes a verified factor. The owner must then sign in again and enroll and verify a new TOTP factor; the database AAL2 requirement remains in force, so password-only access does not restore admin access. This recovery operation is not implemented yet; do not remove factors with ad-hoc SQL or disable MFA.

## Validation so far

- `npm ls --depth=0`: passed.
- `npm run lint`: passed after the Phase 2 implementation.
- `.\node_modules\.bin\tsc.cmd --noEmit`: passed.
- `npm run build`: passed with the local environment loaded after protected page content was placed behind request-time Suspense boundaries. Next.js emitted a non-blocking notice about a parent-directory lockfile.
- After the MFA QR/enrollment fix, lint, TypeScript, and production build all passed. A source scan found no console logging or audit writes containing the TOTP secret.
- The build detected `C:\\Users\\jsesa\\package-lock.json` outside the repository and explicitly ignored it because it is outside the current Git repository. The warning has not blocked the build; no parent file or Turbopack root setting has been changed.
- Browser check at `http://localhost:3000/login`: login page rendered; submitting an invalid email and empty password displayed the separate server-side validation messages. Later, the owner confirmed signed-out route redirects and a sign-in attempt that reached Supabase Auth but had no Workspace profile.
- Browser check at `http://localhost:3000/forgot-password`: the page rendered and an invalid email displayed its server-side validation message. Recovery and invite callbacks with missing parameters redirected to the generic link-unavailable page. At the time of this local check, live reset-email delivery and Workspace invitation acceptance had not been tested; the owner later reported the successful hosted invitation test recorded above.
- Before bootstrap, the owner tested signed-out redirects from `/admin` and `/portal` to `/login`; a sign-in attempt reached Supabase Auth but correctly found no Workspace profile. After bootstrap, signed-out visits to `/admin/settings` and `/admin/audit-logs` also redirected to login. Successful administrator login and live TOTP enrollment remain to be tested.
- Phase 3 implementation validation: `npm run lint` passed; `npm run build` passed with TypeScript and production route generation; and the standalone TypeScript check passed. The former local seed/isolation scripts were syntax-checked before being removed. The production build still prints the existing non-blocking parent lockfile notice.
- The separate `tsc --noEmit` check initially encountered stale generated route types under `.next/dev/types`; after the production build regenerated route types, the standalone check passed.
- Browser check on the running local app: signed-out `/admin/clients` and `/portal/account` both redirected to `/login` with the requested destination preserved. An authenticated admin/client browser test was not performed because it would require using the owner's credentials.
- Dependency audit during installation: zero vulnerabilities reported.
- Continued validation on 2026-12-07: `npm run lint` passed, the standalone TypeScript check passed, and `npm run build` passed with all 23 application routes generated. A production-server smoke check returned 200 for `/login` and `/forgot-password`, and 307 login redirects with preserved destinations for `/admin`, `/portal`, `/admin/clients`, and `/portal/account`.
- Follow-up after the invited-client regression failure, before setting up PGlite: local `npm run lint` and `.\node_modules\.bin\tsc.cmd --noEmit` passed; static inspection confirmed 14 result assertions and a final `ROLLBACK`. The SQL test could not yet be rerun locally because neither `psql` nor the Supabase CLI was installed. The owner confirmed the hosted rollback and zero fixture counts with a read-only query; no database connection or live data was accessed from this workspace.
- Rechecked on 2026-12-07 after the cleanup report and before setting up PGlite: `npm run lint` and `.\node_modules\.bin\tsc.cmd --noEmit` passed; the SQL file still had 14 result assertions. No local PostgreSQL/Supabase CLI was available at that point, so no SQL test was executed.
- Local static review on 2026-12-07 confirmed the updated SQL test has 14 result inserts, begins a transaction and ends with `ROLLBACK`; the migration preserves the `is_admin()` branch, restricts client reads to `auth.uid()` with client role and invited/active status, contains no table data DML, and does not disable RLS. `npm run lint` and the standalone TypeScript check passed. These checks do not substitute for executing the migration and RLS test in a confirmed non-production database.
- Latest isolated database check: the local PGlite harness applied the migrations and ran the full 14-assertion test successfully. All assertion rows passed, cleanup counts were zero for all six fixture categories, both test temp tables were absent, and all four Phase 3 tables retained RLS. No connection to either Supabase project was made. This does not replace hosted validation or authenticated admin/client portal and invitation-delivery testing.
- Final static security review of the Phase 3 migration, RLS test, and related invitation, provisioning and portal authorization paths found no vulnerabilities in the reviewed changes. This was not a hosted-database or deployed-application review; no database action was taken for that review, and the invited-client migration remains unapplied to either project. The owner's later hosted validation report supersedes the earlier pending-validation status; Phase 3 is complete on that reported evidence.
- After the portal presentation-only update, `npm run lint` and `.\node_modules\.bin\tsc.cmd --noEmit` passed. No database or authenticated hosted flow was run for these UI changes.
- On 2026-12-07, confirmed without printing credentials that both configured Supabase URL variables point to the Quozira Workspace project. Updated `src/proxy.ts` to redirect only known dead-session Auth API errors (`refresh_token_not_found`, `refresh_token_already_used`, `session_expired`) to sign-in while preserving the original destination and Supabase cookie updates; unrelated auth errors still surface. `npm run lint`, `.\node_modules\.bin\tsc.cmd --noEmit`, and `npm run build` passed. The owner then reported that a fresh private-window sign-in reached the admin page. This verifies that admin sign-in attempt, but not invite delivery or client access; no invitation was sent from this session.

## Autonomous Block 1 update (2026-12-09)

### Current queue order

1. Finance access and soft-delete drafts, rollback test, and gated app behavior.
2. Profile, photo, bio, invitation, and position migrations/tests behind `PROFILES_ENABLED`.
3. Phase 4 services/subscriptions and client service views behind `PHASE4_ENABLED`.

### Completed local work

- Read the available workspace/go-live/permissions/progress documentation. `docs/MASTER_BUILD_INSTRUCTIONS.md` is absent; the absence and assumptions are recorded in `docs/DECISIONS.md`.
- Added `docs/AUTONOMOUS_BLOCK_1.md`, preserving the autonomous-block text visible in the received prompt. The supplied text ends mid-sentence after “unassigned”; the missing remainder was not fabricated.
- Added `docs/DECISIONS.md`, `docs/FLAGS.md`, and the ordered owner checklist `docs/WHEN_I_RETURN.md`. The checklist includes complete SQL source text, read-only verification queries, expected outputs, recovery guidance, and exact SQL Editor steps.
- Added `FINANCE_SOFT_DELETE_ENABLED=false`; profile gate uses `PROFILES_ENABLED=false`. The `.env.example` defaults for all three server-side flags remain off; following the owner's approval and hosted Phase 4 application, local `.env.local` now has `PHASE4_ENABLED=true`.
- Hardened the accountant-only finance draft with a preflight and an explicit authenticated-only grant on `has_finance_access`. AAL2 is required; access is limited to the Super Administrator and accountant role. Accountant access does not rely on a pre-existing grant row.
- Hardened the finance soft-delete draft with a preflight, explicit removal of DELETE table privileges, explicit function grants/revokes, old export signature removal, and the deleted-expense receipt restriction.
- Extended `supabase/tests/finance_soft_delete_restore_security.sql` to cover finance-role boundaries, rejected non-accountant grants, accountant editing/voiding, deleted receipt authorization, no hard deletes/DELETE grants, and audit/restore behavior. Its result table has **10 rows**.
- Gated soft-delete/restore actions, deleted-record UI/export fields, and the new five-argument export RPC. Default payment/expense lists, totals, and exports omit voided/deleted rows. The pre-existing Manage categories link and Super Administrator starter-category action already met the requested behavior and remain based on existing tables/session access.
- Tightened the profile drafts with preflights and explicit grants; profile contact visibility changes require AAL2; the public client staff-list exposes only name/photo/position, with email/phone in a separate opt-in function. Photo replacements retain a cleanup queue, with immediate server cleanup and a Super Administrator retry action.
- Expanded the profile rollback test for self-position denial, bio length, photo audit, and cleanup tracking. It now has **9 result rows**.
- Restricted Phase 4 service catalogue reads through RLS to admins, staff assigned to a subscribed client, and clients with an active subscription. Added `20261209090200_phase4_service_catalogue_visibility.sql` for already-migrated databases and expanded the local-only Phase 4 test to **27 assertions**.

### Validation status

- The assistant did not run SQL or access a hosted project. The owner reports that the first finance migration and its verification succeeded. The soft-delete migration stopped at preflight because the old four-argument export function was absent; the subsequent read-only verification found the expected eight deletion columns, new export signature, grants, and constraints. The migration was not retried.
- The owner reports that the first finance rollback-test attempt stopped during receipt-fixture setup because its fixture set `updated_by`, which the trigger fills itself. The test draft and checklist copy were corrected. The owner then reported that all 10 result rows passed and the post-test cleanup query returned zero. The Step 2 verification query also returned the expected eight deletion columns and true values for all remaining checks; the migration itself was not rerun after its preflight stopped. The Finance checkpoint is recorded as verified by owner-reported results; keep its feature flag off until separately approved.
- The owner reports that all four profile migrations succeeded and their read-only verifications passed. The first profile rollback-test run failed at the assigned-staff display assertion because it expected the fixture name after changing it. The assertion and checklist copy were corrected; the owner reports the corrected rerun returned all nine result rows with `passed=true` and cleanup returned zero. After the owner asked to enable profile editing locally, `PROFILES_ENABLED=true` was added to the ignored `.env.local`; the Finance and Phase 4 flags were not changed.
- The owner shared local UI errors for the disabled profile page, profile-photo upload, and finance-receipt upload. The profile gate is enabled only in local `.env.local`. The profile-photo route's UUID validator was missing one 4-character group, rejecting the UUID generated for every photo; the regex is corrected, and the client now distinguishes interrupted requests from unreadable HTTP error responses. The Finance receipt route initially logged an aborted request while its route was compiling and then opaque Supabase error objects; the route now adds operation context to those database errors. No hosted uploads were attempted. Before retrying a receipt upload, refresh Expenses and check for a pending/current receipt; do not retry if one exists.
- Added `scripts/test-phase4-pglite.mjs` and `npm run test:phase4:local`, using `@electric-sql/pglite` with a fresh in-memory database and local Auth stubs. The runner applied only the checked-in foundation, client-security, and Phase 4 migrations, then ran `supabase/tests/phase4_security_local.sql`. All 27 assertions passed, fixture cleanup counts were zero, and all seven Phase 4 tables retained RLS. This is local-only evidence and does not establish hosted migration state.
- After sign-in, the local `/finance/expenses` page exposed a Next.js blocking-prerender issue. Added a route-level Suspense boundary and `await io()` before request-time auth and date reads, following the installed Next.js guidance. The authenticated page then rendered with its current-date default and Manage categories link; the issue indicator was no longer present. The page still logs Supabase session warnings, but no Next.js rendering error appeared in the verified load.
- Targeted ESLint and `npx tsc --noEmit` passed after the profile-photo changes. The Finance/profile SQL outcomes remain owner-reported; the Phase 4 SQL test was run only in local PGlite. `npm run build` was not rerun after the latest edits.
- On 2026-12-09, isolated Auth requests intermittently returned HTTP 504 (`request_timeout`/`context deadline exceeded`) while the local Auth service timed out on its database request. Restarting only the isolated Auth container restored its response; a synthetic manager then signed into the app and rendered `/admin`. The synthetic manager account/profile were removed afterward. The remaining staff/project and employee/client browser workflows are postponed at the owner's request. Added server-runtime Supabase configuration support and a distinct user-facing message for 5xx sign-in failures; ESLint, TypeScript, and `npm run test:phase4:local` passed (27/27, zero PGlite fixtures, RLS on all seven Phase 4 tables). The normal app was restored on port 3000 with its configured environment. Existing hosted user accounts were not modified. At the time of this earlier sign-in work no hosted migrations or feature flags were changed; the owner-approved Phase 4 schema application and local flag change are recorded above.
