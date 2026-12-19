# Quozira Workspace: Accountant Guide

## Sign in

1. Sign in with the accountant email and password.
2. Complete MFA before opening finance screens.
3. If finance access is missing, ask the Super Administrator to review the grant.

## Record a payment

1. Open **Finance** and choose **Payments**.
2. Enter the received date, client, amount, currency and method.
3. Add the invoice reference only if it exists.
4. Add a clear note and save.
5. Check the payment in the dashboard or export before finalising the month's records.

## Review invoice payment claims

1. Open **Finance > Invoices** and inspect the client's claimed amount, method, transaction reference and note.
2. Open the optional proof file when one is attached, and verify receipt through the appropriate payment channel.
3. Approve a verified claim to atomically record the payment and update the invoice's paid amount and balance. Reject an incorrect claim with a clear review note so the client can correct it.
4. Download the invoice PDF or statement CSV for reconciliation. The invoice status shows overdue when an unpaid balance remains after its due date.

Only users with full Finance access can review claims or download the Finance statement. A claim is not a recorded payment until it is approved.

## Record an expense

1. Open **Finance** and choose **Expenses**.
2. Enter the expense date, amount, currency, category and payee.
3. Add who paid and an optional client.
4. Upload a permitted receipt if required.
5. Save and confirm that the month dashboard reflects the entry.

## Review and update a budget

1. Open **Finance > Budgets** and select a budget name to read its details.
2. Draft, approved, and closed budgets can be reviewed. Full Finance users can update the name, notes, and amount.
3. Period, expense category, and currency stay fixed after a budget is created.
4. Approve a draft, close an approved budget, or reopen a closed budget from its details page. Changes are recorded in the audit log.
5. Budget details are viewed in the workspace; there is no budget PDF download.

## Categories

- Use an existing category before creating a new one.
- Deactivate a category instead of deleting it when old records depend on it.
- Use consistent names so monthly summaries remain clear.

## Correct a record

- Edit only the fields that are wrong.
- Void a payment or expense only with a required reason.
- Keep voided records for audit history.
- Do not use deletion as a substitute for a void.

## CSV exports

1. Open **Finance > CSV export**.
2. Choose one record type and date range.
3. Include voided records only when needed for reconciliation.
4. Download the file and store it outside the repository.
5. Keep two encrypted copies in separate approved locations.

CSV exports are reconciliation copies, not database backups or an accounting-system replacement.

