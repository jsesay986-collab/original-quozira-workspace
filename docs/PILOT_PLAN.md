# Pilot Plan

## Status

Planning only. No client or production test fixture will be added until the owner approves production readiness and backup/MFA/recovery safeguards.

## Pilot size

Start with two or three low-risk active clients whose staff agree to a managed, supported rollout.

Do not include:

- fake records mixed with real hosted records;
- clients who have not agreed to the pilot;
- sensitive data that is not required for testing;
- real payment or receipt data until the backup and finance migration state is verified.

## Before pilot start

- confirm backups and secret-key replacement;
- confirm MFA/recovery for staff;
- confirm a separate or approved production project;
- confirm no untested feature flags are enabled;
- confirm invitations, password reset and MFA work;
- confirm client, staff and accountant access boundaries;
- confirm support-ticket and attachment behavior;
- confirm export and backup storage instructions;
- assign one owner for pilot issues.

## Measures

Measure:

- successful staff and client invitations;
- successful sign-in and MFA completion;
- time to complete a client onboarding;
- support-ticket submission, reply and resolution time;
- project/task visibility errors;
- work-request submission and conversion success;
- CSV export success;
- audit event completeness;
- mobile usability problems;
- receipt and document download success;
- staff confusion, support requests and manual workaround count;

## Feedback collection

Ask each pilot client:

- can you find the project/task information you need;
- can you submit a work request and ticket;
- is the account and profile information clear;
- was invitation or MFA confusing;
- did you see any unrelated or missing information;
- what screen or action caused delay or doubt;
- what should be changed before wider rollout.

Ask staff:

- did role access match responsibilities;
- did MFA block or delay normal work;
- were work requests and tickets easy to use;
- did finance exports reconcile with Excel;
- did audit logs answer a security/admin question;
- what repeated manual step should be removed.

## Pilot stop conditions

Stop immediately for:

- cross-client data exposure;
- unauthorized finance access;
- lost MFA lockout;
- data loss or unexpected deletion;
- failed audit logging for sensitive exports or downloads;
- broken account role or suspension behavior;
- privacy or confidential-file exposure.

Do not continue adding pilot users after a stop condition until the issue is fixed and retested.

## Feature prioritisation

After each pilot period:

1. classify findings by security, data integrity, usability and value;
2. fix security and data integrity issues first;
3. re-test in the isolated environment;
4. obtain explicit approval before enabling hosted fixes;
5. rank remaining features by pilot impact;
6. record accepted and deferred findings.

