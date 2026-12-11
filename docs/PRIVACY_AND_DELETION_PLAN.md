# Privacy and Deletion Plan

## Status

Planning only. This is not legal or accounting advice and is not a privacy policy or legal document. It must be reviewed by a lawyer and accountant before implementation or launch.

## Purpose

Define what personal data the Workspace stores, who can see it, how deletion requests could be handled, and what records must remain for business and accounting purposes.

## Data inventory

| Area | Personal data | Main visibility |
|---|---|---|
| Profiles | name, email, phone, job title, timezone, profile photo, role, status | Profile owner; assigned staff and administrators according to RLS |
| Client companies | company contact, billing email/address, country, industry, account manager | Administrators and assigned staff only as permitted; client users see their own company |
| Client users | membership, primary-contact flag, invitation status | Super Administrator, administrators and own client membership as permitted |
| Staff assignments | employee/manager and client relationships | Administrators; affected managers/employees according to RLS |
| Projects and tasks | names, descriptions, assignee, due dates, client visibility | Administrators and assigned staff; limited client-visible fields |
| Time entries | employee, client, project/task, work date, hours, description | Assigned staff and authorised reporting; no public/client raw rows |
| Work requests | submitter, title, description, company, status | Client owner and authorised assigned staff |
| Conversations and tickets | visitor/contact details, message bodies, attachments, internal comments | Assigned staff; client only for permitted own-company records |
| Documents | uploader, filename, storage path, category, visibility | Internal or client-visible according to document rules |
| Finance | payment and expense records, payee, payer, reference, note, receipt metadata | AAL2 and finance-authorised staff only |
| Audit logs | actor, action, entity, timestamps, limited old/new data | Ordinary administrators and authorised finance viewers within separate access rules |
| Auth | email, password authenticator data, sessions, MFA factors | Supabase Auth and authorised recovery operations only |

## Data outside the database

- Supabase Storage profile photos and ticket/receipt objects.
- Supabase Auth factors and session data.
- Vercel application and server logs.
- Supabase database and Storage backups.
- Email provider and mailbox copies, if a provider is later configured.
- Export CSV files downloaded to an owner-controlled location.

These copies need a separate deletion and retention review.

## Proposed deletion principles

1. Never hard-delete business records merely to remove a person's name.
2. Where deletion conflicts with accounting or business-record retention, anonymise the person and remove optional profile/contact fields.
3. Keep transaction references and historical links only for as long as approved retention rules allow.
4. Keep immutable audit context where it does not expose private old/new record contents.
5. Delete or anonymise associated Storage objects only after retention review.
6. Remove active auth access and invitations.
7. Return a confirmed deletion report that distinguishes anonymised records, deleted copies and records retained by law or contract.

## Anonymisation design

For a person who requests deletion or whose account ends:

- replace display name with an opaque label such as `Deleted user <short UUID>`;
- remove phone, timezone, avatar URL and optional profile fields;
- replace the email with an anonymised no-mail address or remove it where the schema permits;
- revoke active sessions and remove or invalidate the MFA factor through the approved recovery process;
- suspend or remove invitations and remove future messaging identity;
- replace free-text author names in export copies where safe;
- preserve actor references only where audit or accounting records require attribution;
- preserve payment, expense, project and invoice history as required, but remove personal notes and identifiers not needed for the business record;
- remove private profile-photo and other user-controlled files according to retention rules.

Do not reuse anonymised identifiers for another real person.

## Retention review needed

A lawyer and accountant should decide:

- profile and staff-record retention periods;
- client-company and inactive-client retention periods;
- finance-record and receipt retention periods;
- audit-log retention periods;
- ticket, message and attachment retention periods;
- backup and CSV-export retention periods;
- rules for legal holds;
- rules for child or employee data, if applicable;
- jurisdiction-specific data subject rights;
- notification requirements for deletion or correction requests;
- the correct legal basis for processing, if required.

## Questions for the lawyer

- What privacy notice and deletion process are required for Quozira's jurisdictions?
- How should staff, client users and website visitors be treated differently?
- Can accounting and audit records be retained after removing the person's identity?
- How long should invoices, payments, expenses and receipts be retained?
- How should legal holds affect deletion requests?
- Which roles need access to deletion or anonymisation records?
- How should data in Supabase, Vercel, Zoho, GitHub and downloaded CSV exports be handled?
- What response time and confirmation process should apply?
- What records must remain for tax, fraud, dispute or employment purposes?
- How should cross-border storage and the EU data centre be described?

## Questions for the accountant

- Which finance records must remain for statutory accounting and tax support?
- How long should receipts and payment references be retained?
- What identifiers may be removed without weakening audit or reconciliation records?
- Can a payer/payee name be anonymised, or must the original be retained?
- How should historical exports be reconciled after later anonymisation?
- What backup and CSV records should be kept for monthly accounts?

## Approval required

No deletion or anonymisation implementation should be built until:

- the lawyer and accountant review the plan;
- retention periods are recorded;
- the Super Administrator approves the operational process;
- a rollback-only test is prepared for profile, auth, Storage and business-record boundaries.

