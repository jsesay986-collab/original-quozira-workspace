# Mobile Design and Main-Screen Check

## Status

Planning and implementation checklist only. Browser tests requiring a shared authenticated session are pending.

## Screens to test

- login and MFA setup/verification;
- Super Administrator admin overview;
- client list and client detail;
- staff list and staff detail;
- finance dashboard/payments/expenses/categories/export;
- projects, subscriptions, work requests and time entries;
- support tickets and ticket detail;
- client portal overview/projects/services/work requests/tickets/messages/profile;
- audit logs and backups/exports;
- settings and invitation forms.

## Phone-width checks

At approximately 375 px and 390 px width:

- no horizontal page overflow;
- navigation drawer opens/closes by button, overlay and Escape;
- focus is visible and retained correctly;
- active navigation remains clear;
- cards and forms stack safely;
- tables do not hide required actions without an alternative;
- date, amount and status fields remain readable;
- destructive actions are separated and confirm intent;
- messages/errors stay associated with fields;
- export and submit buttons remain reachable.

## Permission and behavior boundary

Mobile fixes must not change:

- role checks;
- MFA requirements;
- RLS;
- finance access;
- client data scope;
- audit behavior;
- submitted record values.

## Result tracking

Record per screen:

- pass/fail;
- observed issue;
- screenshot or exact viewport;
- UI-only fix;
- any permission or behavior concern;
- owner retest needed.

