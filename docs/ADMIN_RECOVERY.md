# Administrator MFA Recovery

## Purpose

This runbook documents the approved future process for restoring staff access after a lost or replaced authenticator. It is a proposal only and has not been implemented or approved for hosted use.

## Rules

- Never disable MFA or edit MFA factors with ad-hoc SQL.
- Never change Auth settings or use Dashboard factor removal without the approved operating procedure.
- Never expose, copy, or store an authenticator secret or backup code in this repository or in chat.
- Never bypass the last-Super-Administrator protections.
- Never recover an account without an audit trail.

## Existing safeguards

The Workspace already:

- requires AAL2 for Super Administrator and administrator access;
- requires AAL2 for finance access;
- supports TOTP enrollment and verification;
- prevents a user from changing their own staff role;
- prevents the last Super Administrator from being demoted or suspended;
- requires an AAL2 Super Administrator for sensitive finance and role operations.

## Proposed recovery operation

1. The affected staff member reports the exact account and the reason factor access was lost.
2. A second authorized person verifies the identity through an approved independent channel.
3. A second active Super Administrator or the documented approval owner authorizes recovery.
4. The system creates an audit event with the requested account, approver, actor, reason, and timestamp.
5. The recovery operation removes or invalidates only the lost TOTP factor.
6. The account remains unable to reach protected staff features.
7. The affected member starts new authenticator enrollment and completes AAL2 verification.
8. The system records the re-enrollment and successful verification.
9. Another authorized reviewer confirms the account is back in the correct role and status.

## Account-owner and owner-location safeguards

The owner should keep:

- one primary authenticator device;
- one approved second device or duplicate account setup;
- authenticator recovery information in two separate physical or encrypted locations.

Do not keep recovery data beside the primary device or in this workspace.

## Owner setup of a second Super Administrator

Before approving broad MFA enforcement:

1. Choose a trusted second account and confirm that person can receive invitation and recovery communications.
2. Create or promote the account through the existing approved staff-role process.
3. Require and verify MFA on the second account.
4. Test `/admin` access and a non-destructive AAL2 protected action.
5. Confirm the existing last-Super-Administrator protection still blocks removal of the final active Super Administrator.
6. Document who holds the second authenticator and where recovery details are stored.

## Rollback

The recovery design must allow a rollback-only test that proves:

- unauthorized users cannot recover another factor;
- a non-Super-Administrator cannot recover a factor;
- an AAL1 Super Administrator cannot recover it;
- a recovery event is audit logged;
- an AAL1 session remains denied after recovery;
- a successful re-enrollment reaches AAL2;
- the last-Super-Administrator protection remains intact.

No hosted rollback or recovery action is planned until the owner approves the final design at S2.
