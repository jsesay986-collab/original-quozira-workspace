# Separate Production Project Rebuild Plan

## Purpose

This plan defines how to rebuild the Quozira Workspace in a separate production Supabase project. It is planning only and requires an S2 owner decision before any project is created or paid plan is chosen.

No hosted project will be created or changed until the owner explicitly approves it.

## One project or two projects

### Keep one project

Advantages:

- fewer projects and lower management cost;
- existing users and data stay in one place;
- lower setup and migration effort.

Risks:

- local mistakes can affect live business records;
- restoring or testing the database can affect real users;
- the website-chat project remains separate regardless.

### Use separate production projects

Recommended for a production rollout:

- keep the current Quozira Workspace project for migration and validation;
- create a new project only for production;
- keep the website chat in its existing separate project.

Advantages:

- production data and users are isolated from development;
- migrations can be tested on a clean project;
- a failed migration is less likely to affect the current workspace.

Costs and manual setup increase. Check current Supabase pricing and storage/backup limits on the official pricing and backup pages before deciding.

## Migration order

Apply migrations in filename order, one file at a time. Do not paste more than one migration into a SQL Editor query.

1. `20261207000100_foundation.sql`
2. `20261207000200_require_mfa_for_admin_access.sql`
3. `20261207110000_phase3_client_schema.sql`
4. `20261207110100_phase3_client_security.sql`
5. `20261207233000_phase4_services_work.sql`
6. `20261208011000_add_accountant_role.sql`
7. `20261208013500_phase3b_finance_access.sql`
8. `20261208020500_phase3b_finance_records.sql`
9. `20261208030000_phase3b_finance_records_repair.sql`
10. `20261208223000_finance_access_accountants_only.sql`
11. `20261208223100_finance_soft_delete_restore.sql`
12. `20261208230000_profiles_self_service_and_access.sql`
13. `20261208230100_profile_photos_and_client_team.sql`
14. `20261209090000_profiles_display_and_access_hardening.sql`
15. `20261209090100_profile_photo_cleanup_tracking.sql`
16. `20261209090200_phase4_service_catalogue_visibility.sql`
17. `20261209230000_phase5_support_tickets.sql`
18. `20261210010000_phase5_ticket_attachments.sql`

Before applying, remove duplicate entries from the operational copy and compare migration history. In a brand-new database, migration `20261208011000_add_accountant_role.sql` should be applied once, immediately after the foundation/client/security migrations and before the finance migrations. It must not be pasted twice.

Stop before applying any migration that is already known to exist in the target project. The current workspace project has no complete Supabase CLI migration ledger, so never use `db push` until the migration state is reconciled.

## Manual settings not stored in migrations

Configure these only in the explicitly approved production project:

### Auth

- Email/password provider
- public signup disabled
- invitation behavior
- password reset behavior
- email confirmation policy
- TOTP MFA enrollment and verification
- JWT and session settings
- Site URL
- additional redirect URLs
- password rate limits
- email/OTP limits
- email templates
- SMTP provider and sender settings

Use `workspace.quozira.com` as the production Site URL only after DNS and deployment approval. Do not use the website project URL or the local URL.

For production invitations and password recovery:

- Set the Vercel production `NEXT_PUBLIC_SITE_URL` to `https://workspace.quozira.com`. Production redirects are pinned to this canonical Workspace origin by `getWorkspaceUrl()`; keep local and preview settings separate.
- Set Supabase Auth **Site URL** to `https://workspace.quozira.com` and allow `https://workspace.quozira.com/**` in the redirect URL list.
- In **Auth → Email Templates → Invite user**, set the subject to `You're invited to Quozira Workspace` and paste `docs/email-templates/invite-user.html` as the HTML body. Its button and fallback link target `https://workspace.quozira.com/auth/invite/confirm?type=invite` and append Supabase's dynamic `{{ .TokenHash }}`. This avoids falling back to a stale Supabase Site URL while preserving the app's `verifyOtp` token verification and password setup.
- In **Auth → Email Templates → Magic Link**, update the existing template from `docs/email-templates/magic-link.html` too. Invited users who already have a confirmed Auth account are resent a magic link; that template must target the same callback with `type=magiclink` and the dynamic token hash.
- Apply and verify these settings in the approved production Supabase project. Do not change production Auth settings until deployment/DNS approval.

### Storage

Create private buckets and verify:

- profile photos:
  - private
  - JPEG/PNG/WebP
  - maximum 2 MB
  - no direct `anon` or `authenticated` access
- finance receipts:
  - private
  - PDF/JPEG/PNG
  - maximum 5 MB
  - no direct `anon` or `authenticated` access
- ticket attachments:
  - private
  - PDF/JPEG/PNG
  - maximum 5 MB
  - no direct public access

Confirm bucket names and policies match the application and migrations.

### Email

- Configure Zoho or another approved SMTP account in Supabase Auth.
- Configure the exact approved invite, confirmation, recovery and notification templates.
- Verify sender domain and DNS records.
- Do not state that email is working until a real invitation or reset test passes.

### Vercel and DNS

- Add the production Supabase URL and publishable key to Vercel server/public variables.
- Add the production server-only secret key only to the server environment.
- Set production feature flags only after their migrations and settings are verified.
- Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in Vercel.
- Set server-only Supabase variables only in server environments.
- Configure `workspace.quozira.com` after DNS approval.
- Do not copy secrets into this repository or chat.

## Feature flags

Keep flags off during initial migration verification until each feature is approved:

- `FINANCE_SOFT_DELETE_ENABLED=false`
- `PROFILES_ENABLED=false`
- `PHASE4_ENABLED=false`
- `PHASE5_ENABLED=false`
- `PHASE5_ATTACHMENTS_ENABLED=false`
- `PHASE5_MESSAGES_ENABLED=false`

Enable each flag only after its migration, route, auth, RLS and isolated tests have passed.

## Local empty-database verification

Before touching any hosted production project:

1. Start a fresh isolated Supabase local database.
2. Reset it so no existing user or business fixture remains.
3. Apply every migration in the exact order above.
4. Run the repository rollback-only security tests.
5. Verify RLS remains enabled on all required tables.
6. Verify no anon or service-role grants were accidentally widened.
7. Verify the migration finishes successfully from zero with no manual repair.
8. Record the exact command, output summary and any file that still needs correction.

Do not add real or fake hosted business records during verification.

## Rollback and recovery boundaries

- Stop immediately on any migration error.
- Do not manually repair a new project with ad-hoc SQL.
- Do not rerun a non-idempotent migration.
- Keep feature flags off until verification passes.
- Never use CSV export as a substitute for a database restore.
- Confirm backups and Storage-object backup coverage before real data is entered.

## Suggested verification report

After an empty local migration run, record:

- migration file count;
- first failing migration, if any;
- RLS table count;
- rollback-test pass count;
- fixture cleanup count;
- bucket names and policies;
- remaining feature flags;
- exact hosted changes still pending approval.
