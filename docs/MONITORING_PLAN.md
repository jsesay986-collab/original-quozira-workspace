# Monitoring and Health Plan

## Status

Planning only. No monitoring service or dependency has been approved or added.

## Recommended minimum before launch

1. A public health route that reports only application readiness, with no database secret or row details.
2. Vercel runtime logs and deployment health checks.
3. Supabase Dashboard logs for Auth, Database, Storage and API activity.
4. A review routine for failed logins, role changes, exports, deletions and restores.
5. Alerts for repeated sign-in failures, migration errors, export errors, receipt failures and health-check failure.
6. A documented incident owner and response time.

## Health route

Create `/api/health` only after design approval. It should:

- return a small success response when the app process is available;
- check the minimum database/auth dependency without exposing secrets;
- avoid returning environment names, URLs, keys or row counts;
- set `cache-control: no-store`;
- be suitable for a Uptime check.

Do not add credentials or service-role access to browser or public health checks.

## Application logs

Log:

- route/action failure category;
- request type and timestamp;
- safe entity ID;
- authorization denial reason;
- auth and MFA result;
- export attempt and range metadata;
- upload/download denial and success.

Do not log:

- passwords;
- MFA codes or enrollment secrets;
- Supabase secret keys;
- CSV contents;
- payment or expense notes;
- receipt contents or Storage paths;
- cookies or authorization headers.

## Failed-login logging

Supabase Auth and application login actions should be reviewed for:

- repeated failed password attempts;
- invalid refresh tokens;
- MFA challenge failures;
- invitation/reset abuse;
- sign-ins from unexpected regions or devices.

The owner must review privacy, retention and alert limits before any third-party identity or IP service is used.

## Audit review routine

Weekly:

- role changes;
- account invitations, suspensions and reactivations;
- finance exports;
- deletions, voids and restores;
- receipt uploads/download denials;
- MFA enrollment and verification;
- failed login and session errors.

Use the existing `/admin/audit-logs` page and CSV export initially. Finance audit events require finance access and AAL2.

## Proposed free or low-cost options

Options remain proposals only:

- Vercel deployment/runtime logs
- Supabase Dashboard logs
- a simple external uptime service
- a notification email or chat alert integration

Do not add a dependency or paid service until the owner approves the exact tool and recurring cost.

