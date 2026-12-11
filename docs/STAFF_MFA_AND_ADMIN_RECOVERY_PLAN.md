# Staff MFA and Admin Recovery Plan

## Status

Planning only. No Supabase Auth setting, MFA factor, profile role, migration, or hosted project state is being changed.

## Existing state

- App and database rules already require AAL2 for `super_admin` and `admin` access.
- Finance access also requires AAL2.
- The MFA setup and verification pages support TOTP authenticator apps.
- Supabase recovery codes are not currently available to this app.
- Clients remain optional for MFA in the current rollout.
- Staff roles currently include `manager`, `employee`, and `accountant`.
- The database protects the last and last-active Super Administrator from demotion, suspension, or removal.
- Existing staff-role changes require an AAL2 Super Administrator and prohibit changing a user's own role.

## Staff-wide MFA proposal

Require AAL2 for active staff roles:

1. `super_admin`
2. `admin`
3. `manager`
4. `employee`
5. `accountant`

Clients remain outside the staff-wide requirement.

The implementation should:

- Extend app role guards to require AAL2 for all five staff roles.
- Add the staff roles to MFA-sensitive database helpers without widening grants.
- Route every staff account without a verified TOTP factor to MFA setup.
- Route staff accounts with a verified TOTP factor to MFA verification.
- Keep a clear lockout-prevention message during setup.
- Retain the existing AAL2 requirement for finance access.
- Add an isolated rollback-only security test covering all staff roles, AAL1 denial, AAL2 success, and client isolation.

## Safe rollout

1. Create the second active Super Administrator and verify a second authenticator before broad enforcement.
2. Enroll and verify MFA for the owner and all other staff accounts.
3. Confirm every staff account can sign in, reach the correct home screen, and use required functions at AAL2.
4. Enable the staff-wide app guard.
5. Apply the matching database migration only after the isolated rollback test passes.
6. Recheck that clients remain able to use their existing optional-MFA behavior.
7. Retain the previous migration and guard configuration until verification is complete.

Do not enable broad enforcement before staff have enrolled and tested authenticator access.

## If a staff member loses an authenticator

- Stop and identify the account and affected access.
- Do not disable MFA by changing application or database settings ad hoc.
- Use only the approved, audited recovery operation.
- Require verification that the requester is the real account owner and authorized Super Administrator.
- Record who approved and performed the recovery, why it was needed, and when it occurred.
- The affected user enrolls a new authenticator and verifies it before access resumes.
- Preserve audit history and preserve the last-Super-Administrator protections.

## Admin recovery proposal

The approved recovery operation should be:

- Restricted to an AAL2 Super Administrator.
- Implemented as an audited server action or runbook, never ad-hoc SQL.
- Separate from normal staff role changes.
- Able to recover a lost factor only for the intended staff account.
- Unable to demote or suspend the last Super Administrator.
- Unable to disable TOTP requirements.
- Followed by mandatory re-enrollment and AAL2 verification.

No recovery operation should remove an existing factor without both:

- a verified authorized actor, and
- an audit event recorded before access resumes.

## Second Super Administrator setup

The owner should have a second active Super Administrator before MFA is enforced broadly.

Recommended safeguards:

- Use a distinct person and distinct authenticator device if staffing and trust boundaries permit.
- Keep both devices and recovery information under owner-controlled custody.
- Store authenticator recovery data in at least two separate approved locations.
- Preserve the existing last-Super-Administrator database protection.
- Test the second account's login and AAL2 access before relying on it for recovery.
- Never share an authenticator secret or recovery information between accounts.

## Approval stops

- **S1:** explicit approval is required before staff-wide MFA implementation or migration application.
- **S2:** explicit approval is required for the exact second-Super-Administrator and recovery approach.
- No hosted Supabase Auth setting, factor, role, or migration change is authorized by this plan.

