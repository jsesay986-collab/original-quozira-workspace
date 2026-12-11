GO-LIVE AND SAFETY ADDENDUM FOR QUOZIRA WORKSPACE

First, save this entire message, unchanged, as docs/GO_LIVE_ADDENDUM.md. Then add every item below to the queue in docs/PROGRESS.md and to docs/GO_LIVE_CHECKLIST.md (create it). This addendum EXTENDS docs/MASTER_BUILD_INSTRUCTIONS.md and never overrides its rules: explain-first, complete SQL shown as plain text in fenced code blocks, rollback-only tests, stop points S1 to S5, nothing on the hosted project without my approval, no secrets in chat, no touching the website repository or the website-chat Supabase project, no hard deletes of business records, no widened grants.

HOW TO WORK ON THIS ADDENDUM
1. Do not stop the current queue. Put these items in the order listed in "ORDER" below, and do each one when its turn comes.
2. For every item, label who does what: COPILOT (you build or write it), ME (only I can do it; give me exact step-by-step instructions), OTHER (a lawyer, my accountant or another professional; explain what to ask them).
3. For ME items: explain everything step by step, assuming I know nothing: what it is, why it matters, exact clicks, what I should see, what to do if it fails.
4. At the end of every queue item, add one line to the report: "GO-LIVE ITEMS STILL OPEN" with the list, and remind me of the three most important.

ITEMS
2. BACKUPS AND DATA EXPORT (ME + COPILOT). Explain what backups my Supabase plan includes and how to check it in the dashboard, and what plans cost (I will decide, S2). Build, in the admin area, CSV exports for clients, payments, expenses (already built, verify), categories and the audit log, each audit-logged, using the same Excel-safe CSV rules as the finance export. Write a short routine in docs/BACKUP_ROUTINE.md: what to export, how often, where to keep the copies, how to restore.
3. SEPARATE PRODUCTION PROJECT (COPILOT plans, ME decides at S2). Explain the options and costs: keep one project, or create a separate production Supabase project. Write docs/REBUILD_FROM_SCRATCH.md: the exact order to apply every migration in a brand-new project, the manual settings that are not in migrations (Auth settings, email templates, SMTP, storage buckets, Site URL), and verify in your local test environment that all migrations apply cleanly in order on an empty database. Do not apply anything to the hosted project.
4. MFA FOR ALL STAFF (COPILOT, S1). Currently MFA (aal2) is required for admin and finance access. Propose and, after my approval, implement requiring aal2 for ALL staff roles (manager, employee, accountant) in the database helpers and in the app guards, with enrollment prompts and a clear message. Clients keep MFA optional for now. Include a rollback-only test, a migration safe for existing rows, and tell me how I avoid locking staff out while they enroll.
5. ADMIN RECOVERY AND A SECOND SUPER ADMINISTRATOR (COPILOT plans, ME decides at S2). Implement the documented admin MFA recovery operation as an audited, Super-Administrator-only server action or runbook; never ad-hoc SQL and never disabling MFA. Propose a safe way to create a second Super Administrator (the existing last-Super-Administrator protections must stay). Write docs/ADMIN_RECOVERY.md in plain language. Tell me to keep my authenticator database in two other places and to set up a second device; explain how.
6. STAFF OFFBOARDING AND ONBOARDING (COPILOT, with the staff invitation item). Build an "Offboard" action for staff: suspend the account, revoke assignments, list every client affected so I can reassign, audit-log it, and give me a checklist to remove their access to client mailboxes (which only I can do). Build a simple onboarding checklist on each client record (contract signed, contacts added, email access set up per agent without sharing passwords, rates and hours entered, portal login tested). NEVER store any client password or credential anywhere in the workspace.
7. PRIVACY AND DELETION (OTHER + COPILOT). Write docs/PRIVACY_AND_DELETION_PLAN.md: what personal data the workspace holds, who sees it, how long records are kept, and a design for deletion requests that conflicts with "never hard-delete": anonymise the person's name, email and profile data while keeping the business records. Plan only. I will have a lawyer and my accountant check retention rules before anything is built. List the exact questions I should ask them.
8. MONITORING (COPILOT plans, ME decides at S2). Plan error logging, a health route, failed-login logging and alerts, and an audit-log review routine (a saved filter or page showing failed logins, role changes, finance exports, deletions and restores). Propose free or low-cost options and ask me before adding any service or dependency.
9. EMAIL LIMITS (COPILOT + ME). Tell me what to check on my Zoho plan about daily sending limits, and compare them with the expected volume of invitations and notifications. Build the notification sending with rate limiting and a log, and still show "email not configured" until a real test passes.
10. LANGUAGE (ME decides at S2). Ask me whether any clients or staff need another language such as French. If yes, plan the structure now, because it is expensive to add later. If not, record that decision.
11. MOBILE (COPILOT). Test every main screen on a phone-sized window and fix layout problems, as part of the design task.
12. HANDBOOK AND TRAINING (COPILOT). Write short, plain-language guides in docs/handbook/: how an admin does the daily tasks, how an accountant records payments and expenses, how an agent handles clients, how a client uses the portal.
13. CONTRACT AND POLICIES (OTHER). Do not write legal documents as final. Provide an outline of what a client service agreement, a privacy policy and a data-processing agreement should cover, and the questions to ask a lawyer. Remind me they must be checked by a lawyer.
14. COSTS LIST (ME + COPILOT). Create docs/COSTS.md listing every paid or possibly paid item: Supabase plan, Vercel plan, domain, Zoho mail, GitHub Copilot, any monitoring tool. Do not state prices from memory; tell me where to check the current price on each provider's website and leave blanks for me to fill.
15. INDEPENDENT REVIEW (OTHER + COPILOT). Prepare a review pack in docs/security-review/: the list of tables with their RLS policies and grants, the functions and their execute permissions, how to run every rollback test, the threat model in plain language, and known open issues. Tell me that a professional developer or security reviewer should read it before launch.
16. PILOT (ME). Help me plan a pilot with two or three clients: what to measure, what feedback to collect, and which features to build first based on it.

ORDER
Do items 1 and 2 immediately (after the current stop point), then 4 and 5 together with the staff accounts queue item, then 6 with staff invitations, 3 and 14 and 15 before deployment, 7, 8, 9, 10 and 13 when I tell you, 11 with the design task, 12 as features finish, 16 before launch.

WHAT YOU MUST NEVER DO IN THIS ADDENDUM
- Never replace, rotate or print any key yourself, and never ask me to paste one into a chat.
- Never change Supabase Auth settings, email templates, SMTP, Site URL, Vercel or DNS without S3.
- Never delete files, data or history.
- Never write legal text as final, or present guesses as legal or accounting advice.
- Never add a paid service, a dependency or a monitoring tool without asking me first.
- Never mix fake data into the hosted project.
- Never weaken a permission to make a test or a feature easier.
- Never claim an item is done unless it was tested; report what you did not test.

IF I REPORT A PROBLEM
Ask for the exact error text or screenshot if missing. Diagnose first, explain it step by step in plain language, propose the smallest fix, and change nothing on the hosted project.
