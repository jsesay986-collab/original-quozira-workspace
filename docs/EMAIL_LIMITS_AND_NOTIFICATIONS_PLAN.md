# Email Limits and Notification Plan

## Status

The Workspace now has a server-only SMTP test sender using the existing SMTP
environment-variable names. Zoho EU is the selected provider. The local SMTP
values are not configured and no test email has been sent from the Workspace.
After explicit owner approval, the Phase 6 migration was applied to the hosted
Workspace project and read-only checks confirmed the three tables have RLS,
six policies, five triggers, and all expected functions. Do not treat invitation
email delivery through Supabase Auth as proof that Workspace notification
emails work.
The Notifications page's generic migration warning was traced to a missing
authenticated `SELECT` grant on `email_attempts`, not missing tables. The owner
approved and the guarded additive grant migration was applied; read-only checks
confirmed the grant and preserved RLS/admin-only policy. A browser refresh after
the correction remains unverified.

The test sender does not yet dispatch automatic ticket or work-request emails.
The email preference control is not evidence that notification delivery is
active.

## Owner checks for Zoho

The owner should check the current Zoho Mail or SMTP plan:

- daily sending limit;
- hourly or burst sending limit;
- number of mailbox accounts;
- SMTP access or restrictions;
- sender-domain verification;
- bounce and spam limits;
- whether provider monitoring or logs are available;
- current official provider price.

Do not use a remembered limit or guess a Zoho plan value.

## Expected Workspace volume

Plan for:

- staff invitations;
- client invitations;
- magic-link and password-reset emails;
- MFA or account recovery notices;
- support-ticket notifications;
- work-request notifications;
- monitoring alerts;
- password and role-change notifications.

The application must rate-limit invitations and notification sends and log the action or failure.

## Implementation rules

- Keep "email not configured" until a real provider test passes.
- Use the workspace Zoho sender domain only after approval.
- Never print or store SMTP credentials in chat or source files.
- Keep provider secrets server-side only.
- Use the existing audit log or dedicated notification log.
- Stop retries after a safe limit and return a clear failure state.
- Never silently claim an invitation or notification was sent.

## Local activation prerequisites

1. Keep the Zoho EU SMTP host and port at `smtp.zoho.eu` and `465` (implicit
   TLS), as previously verified for the owner's mailbox.
2. In the ignored, local-only `.env.local`, configure `SMTP_HOST`,
   `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, and `SMTP_FROM`. Use the
   mailbox's app password and a verified sender address. Do not paste these
   values into chat or commit them.
3. Do not reapply the original Phase 6 migration; it and the approved additive
   email-attempt access correction are applied. Inspect the hosted schema before
   any future migration work.
4. From the admin Notifications page, send one controlled test to an owner
   mailbox. Check inbox and spam, then verify the logged result before enabling
   any automatic notification sends.
5. Add the same secrets to the approved production hosting environment
   separately before deployment. Local `.env.local` does not configure
   production.

No live Workspace notification email has been sent, and no hosted SMTP or Auth
setting was changed for this activation request. The Phase 6 schema migration
was applied after approval.

