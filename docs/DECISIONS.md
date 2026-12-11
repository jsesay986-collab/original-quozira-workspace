# Decisions and assumptions

## Autonomous Block 1

- **Master instructions file:** `docs/MASTER_BUILD_INSTRUCTIONS.md` is absent from this workspace. I followed the explicit safety and stop-point requirements in the task and `docs/GO_LIVE_ADDENDUM.md`; I did not infer unseen instructions.
- **Local-only boundary:** No SQL was run, no Supabase connection was made, and no hosted settings or credentials were accessed. SQL and tests remain drafts.
- **Autonomous-block transcript:** `docs/AUTONOMOUS_BLOCK_1.md` records the full text available in the summarized prompt. The source text visible to me ends mid-sentence after “unassigned”; I did not invent the missing remainder.
- **Finance role access:** The updated `has_finance_access` function allows only active AAL2 Super Administrators and accountants. It does not depend on a pre-existing `finance_access` row for an accountant, so an accountant already in `profiles` is not accidentally locked out by missing legacy grant rows. The role itself remains controlled by the existing Super-Administrator/AAL2 role-change flow. The finance grant trigger rejects grants to non-accountants.
- **Soft-delete gate:** `FINANCE_SOFT_DELETE_ENABLED` defaults to false. Soft-delete/restore actions, deleted-record display, export fields and the five-argument export RPC are disabled until both finance migrations and the rollback test are reviewed and applied.
- **Default finance views:** Payments, expenses, dashboard totals and exports exclude voided and soft-deleted records by default. A history option can include voided records; deleted records and their export fields are available only when the soft-delete gate is enabled.
- **Finance categories:** The existing signed-in-session starter-category action already inserts the requested 14 names case-insensitively and only exposes the button to an AAL2 Super Administrator. The Manage categories link is also already present. No duplicate action was added.
- **Photo cleanup:** Replaced paths are written to `profile_photo_cleanup`; the upload route attempts immediate removal and marks the queue row complete, while the Super Administrator can retry pending removals from Staff administration. Failures are retained in `last_error`.
- **Profile flag:** The server-side profile gate now reads `PROFILES_ENABLED` (not the older `PROFILE_FEATURES_ENABLED`) and defaults off. The complete sequence is the two initial profile/photo migrations followed by the two hardening/cleanup migrations.
- **Phase 4 catalogue:** Catalogue reads are enforced by RLS, not UI filtering: admins can see all services, assigned staff only services associated with their assigned clients, clients only active subscribed services, and unassigned staff none. A follow-up migration handles databases where the original Phase 4 migration has already been applied.
- **Phase 4 first-slice remainder:** The visible prompt ends during the catalogue rule, so implementation is limited to the explicit service/subscription visibility and client portal scope. No additional Phase 4 behavior was invented.
- **Dev overlay:** The VS Code Problems tool returned no compile/lint diagnostics, and the local browser redirected `/finance/expenses` to sign-in. There was no authenticated local session to inspect the claimed “4 Issues” overlay, so this issue is not claimed fixed.

## Alternatives considered

- Requiring SQL-editor runs or using Docker/PGlite in this turn was rejected because no supported local database harness is present in the workspace and the task forbids any hosted execution. Static checks will be reported separately from SQL execution.
- Leaving the Phase 4 service catalogue policy at `is_staff()` was rejected because it exposes all services to unassigned employees and managers. The narrow assignment helper is used instead.
- Backfilling accountant finance grants by impersonating a database user or bypassing the grant trigger was rejected. The AAL2 role check is sufficient and safer for existing accountant profiles.
