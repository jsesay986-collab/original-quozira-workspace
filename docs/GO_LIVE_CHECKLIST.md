# Go-Live Checklist

The addendum is recorded verbatim in [GO_LIVE_ADDENDUM.md](./GO_LIVE_ADDENDUM.md). Follow its order without replacing the active development queue. Items 1 and 2 are scheduled immediately after the current stop point. No hosted database, Auth, email, DNS, Vercel, or key change is authorized by this checklist.

At the end of every queue item, report **GO-LIVE ITEMS STILL OPEN** with the remaining items and remind the owner of the three most important. Never mark an item done unless its specified work was tested; report what was not tested.

## Ordered items and ownership

1. [ ] **Supabase secret key and backups check — ME + COPILOT.** The owner alone replaces/rotates keys. Copilot gives step-by-step dashboard guidance without seeing or printing a key. The owner checks the current plan's backup coverage and decides whether to upgrade (S2). Do not enter real records until backups are confirmed.
2. [ ] **Backups and data export — ME + COPILOT; immediate after the current stop point.** Copilot explains plan backup coverage and current-price lookup steps; owner checks the dashboard and decides at S2. Copilot builds and verifies audit-logged, Excel-safe CSV exports for clients, payments, expenses, categories, and audit logs, then writes [BACKUP_ROUTINE.md](./BACKUP_ROUTINE.md).
3. [ ] **Separate production project — COPILOT plans; ME decides at S2.** Planning is recorded in [REBUILD_FROM_SCRATCH.md](./REBUILD_FROM_SCRATCH.md). Current migration order, manual settings, feature flags and empty-local-database verification steps are documented. Verify migrations on an empty local test database only. No hosted apply.
4. [ ] **MFA for all staff — COPILOT, S1.** Planning is recorded in [STAFF_MFA_AND_ADMIN_RECOVERY_PLAN.md](./STAFF_MFA_AND_ADMIN_RECOVERY_PLAN.md). Admin and finance flows already require AAL2; attendance RPC hardening is local and still requires migration review. Requiring MFA for every manager/employee/accountant flow remains pending. Keep clients optional; include enrollment guidance, a safe rollout and rollback-only test.
5. [ ] **Admin recovery and second Super Administrator — COPILOT plans; ME decides at S2.** Planning is recorded in [ADMIN_RECOVERY.md](./ADMIN_RECOVERY.md); implement only the approved audited recovery path, never ad-hoc SQL or MFA disablement. Owner sets up a second authenticator device and stores authenticator recovery data in two other places.
6. [ ] **Staff offboarding and client onboarding — COPILOT with staff accounts/invitations; ME handles mailbox access.** Planning is recorded in [OFFBOARDING_ONBOARDING_PLAN.md](./OFFBOARDING_ONBOARDING_PLAN.md). Local staff offboarding now preserves assignment history and suspends the profile; hosted migration parity and auth-ban retry workflow must be verified. Owner removes staff mailbox access; no credentials are stored.
7. [ ] **Privacy and deletion plan — OTHER + COPILOT; plan only.** Planning is recorded in [PRIVACY_AND_DELETION_PLAN.md](./PRIVACY_AND_DELETION_PLAN.md). It inventories data and visibility, proposes anonymisation while retaining business records, and lists lawyer/accountant questions. Do not build until reviewed.
8. [ ] **Monitoring plan — COPILOT proposes; ME decides at S2.** Planning is recorded in [MONITORING_PLAN.md](./MONITORING_PLAN.md). It covers health checks, safe logs, failed-login review and audit review. No service or dependency was added.
9. [ ] **Zoho email limits and notifications — COPILOT + ME.** Planning is recorded in [EMAIL_LIMITS_AND_NOTIFICATIONS_PLAN.md](./EMAIL_LIMITS_AND_NOTIFICATIONS_PLAN.md). Owner checks the plan's daily sending limits and no real email test or SMTP change has occurred.
10. [ ] **Language support — ME decides at S2.** Decision planning is recorded in [LANGUAGE_SUPPORT_DECISION.md](./LANGUAGE_SUPPORT_DECISION.md). The owner has not yet selected a language; the app remains English-only.
11. [ ] **Mobile design checks — COPILOT with Item 0.** Planning and screen scope are recorded in [MOBILE_DESIGN_CHECKLIST.md](./MOBILE_DESIGN_CHECKLIST.md). Authenticated phone-width testing remains pending.
12. [ ] **Handbook and training — COPILOT as features finish.** Short plain-language guides are recorded under `docs/handbook/` for [admins](./handbook/admin.md), [accountants](./handbook/accountant.md), [agents](./handbook/agent.md), and [clients](./handbook/client.md). Operational training remains pending.
13. [ ] **Contracts and policies outline — OTHER + COPILOT.** Planning outlines are in [CONTRACTS_AND_POLICIES_OUTLINE.md](./CONTRACTS_AND_POLICIES_OUTLINE.md). A lawyer must review final terms; do not present drafts as legal documents.
14. [ ] **Costs list — ME + COPILOT before deployment.** [COSTS.md](./COSTS.md) includes official provider pages and blank price fields. No prices were guessed and no paid service was enabled.
15. [ ] **Independent security review — OTHER + COPILOT before deployment.** The review pack is in [docs/security-review/](./security-review/). It lists scope, tables/functions, rollback tests, threat model and open issues; a professional reviewer must complete the independent review.
16. [ ] **Pilot with two or three clients — ME before launch.** Planning is in [PILOT_PLAN.md](./PILOT_PLAN.md). It defines measures, feedback, stop conditions and feature prioritisation.
17. [ ] **Private GitHub and secret-history check — ME + COPILOT; carried forward from the earlier checklist.** Local readiness findings are recorded in [GITHUB_SECRET_HISTORY_CHECK.md](./GITHUB_SECRET_HISTORY_CHECK.md). `.env*` ignore behavior passed a local check, no remote was configured, and owner confirmation/history scan remain pending. No history rewrite occurred.

Before deploying auth changes, set a strong, stable `AUTH_RATE_LIMIT_SECRET` in the server-only environment and verify the reverse proxy sanitizes the client-IP headers used for throttling.

## Approval, S1-S5, and completion tracking

- Item 2's export work is scheduled immediately after the current stop point; other items follow the order and dependencies above.
- Item 4 has the S1 approval stop. Items marked S2 require the owner's decision at that stop. Never infer approval for S3 changes to Supabase Auth, templates, SMTP, Site URL, Vercel, or DNS. Respect S4/S5 stops from the governing build instructions when present.
- The referenced `docs/MASTER_BUILD_INSTRUCTIONS.md` was not present when checked; do not invent its S1-S5 definitions. Reconcile this addendum with that file if it is later added. The existing workspace specification remains the fallback.
- Every manual action must be explained first with exact steps, expected result, and failure guidance. Never ask the owner to paste a key or secret into chat.
- The list remains pending until the owner action or Copilot work is completed and its stated verification passes. Planning/documentation alone does not complete operational items.
