# Quozira Workspace Backup and Export Routine

## Workspace implementation status

The following exports are implemented in the application:

- Admin **Backups & exports** screen at `/admin/backups`
- Client company CSV at `/api/admin/export?type=clients`
- Audit-log CSV at `/api/admin/export?type=audit_logs&from=YYYY-MM-DD&through=YYYY-MM-DD`
- Finance payments, expenses and category CSVs at `/api/finance/export`

Client and audit exports are restricted to Super Administrators and administrators.
Finance exports require full finance access. Export actions write audit events.
These screens and routes have not been treated as complete until they have been exercised against the target database.

This is a proposed routine for the owner to confirm. Database backups and CSV exports serve different purposes: a database backup supports project restoration, while these CSVs are convenient snapshots and are not an automatic database restore mechanism.

## Check the Supabase backup plan

Confirm the exact scheduled-backup, retention and point-in-time recovery terms for the owner&apos;s current Supabase plan and organization. Do not rely on remembered plan limits or historical pricing:

- [Supabase backup documentation](https://supabase.com/docs/guides/platform/backups)
- [Current Supabase pricing](https://supabase.com/pricing)

To check the Workspace project:

1. Sign in to the Supabase Dashboard and select the Quozira Workspace organization and project. Do not select the website-chat project.
2. In the project navigation, open **Database** and then **Backups** (scheduled backups).
3. Check the displayed backup dates/times and available retention window. Record the date of the latest backup and the plan shown for the organization.
4. Do not click **Restore** during this check. Restoring replaces the current database state and can cause downtime.
5. To check a paid add-on, open the project's **Point in Time** backup area and inspect its available recovery window. Do not enable or change the add-on without the required approval.
6. If the Dashboard does not show the plan or retention clearly, open the organization's billing/subscription page and compare it with the official pricing page above. Save the plan name and retention period for the owner; do not copy any key or secret.

Supabase's database backups do **not** contain the files stored through Supabase Storage. A database restore does not restore deleted receipt or profile-photo objects. Plan a separate, access-controlled backup for Storage files before relying on them as the only copy.

## Suggested export schedule

Use the Workspace export pages after signing in with the required account:

- **At month-end:** export payments and expenses for the month, including voided records only if needed for reconciliation.
- **Weekly and after substantial client-list changes:** export clients and expense categories.
- **Weekly and after an incident or important administrative change:** export audit logs for the selected date range.
- Keep each export's date range and download date in its filename or a short index kept with the copy.

The payments and expenses export excludes voided records by default. Choose the include-voided option only when the accounting review needs those corrections. Exports are UTF-8 CSVs with spreadsheet-formula protection.

These CSVs do not include receipt or profile-photo files, invitation tokens, passwords, or other credentials. Never save credentials in a backup folder or in this repository.

## Where to keep copies

1. Download the files to an owner-controlled location outside the project repository and outside any public/shared folder.
2. Keep two encrypted copies in separate locations, for example an encrypted local drive and an approved private cloud folder with multi-factor authentication.
3. Limit access to the owner and people who need the data for their role. Client billing data and audit events are sensitive.
4. Do not email exports as ordinary attachments, upload them to a public link, or commit them to Git.
5. Agree a retention period with the accountant and lawyer before routinely keeping older copies.

## Restore and recovery

- For a full database recovery, first identify the closest suitable Supabase backup. A restore replaces current database contents and can make the project inaccessible during the restore. Do not perform a production restore without a separate owner approval and a recovery plan.
- Prefer testing restoration into a separate project when that project and its cost have been approved. Follow the Supabase Dashboard's confirmation flow and verify the restored application before considering any production cutover.
- CSV exports are reference/reconciliation copies. They do not automatically reconstruct related records, permissions, audit history, or Storage objects. Do not bulk-import them into production as a substitute for restoring a database backup.
- After any approved recovery, verify sign-in/MFA, client and staff access boundaries, finance totals, audit events, and the presence of required Storage files.

## Owner confirmation still required

- Confirm the Workspace plan, latest backup date, and retention shown in the Dashboard.
- Decide at S2 whether the current backup window is sufficient or whether another plan/PITR is worth its current price.
- Confirm export frequency, encrypted storage locations, and retention rules with the accountant before treating this routine as final.
