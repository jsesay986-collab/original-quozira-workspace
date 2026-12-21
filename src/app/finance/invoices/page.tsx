import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { requireFinanceAccess } from "@/lib/finance/access";
import { userHasFinanceAccess } from "@/lib/finance/access";
import { isPhase7Enabled } from "@/lib/phase7/availability";
import { areInvoicePaymentProofsEnabled } from "@/lib/finance/payment-proof-availability";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { getInvoiceDisplayStatus } from "@/lib/phase7/documents";
import { InvoiceCreateForm } from "./invoice-create-form";
import { PaymentClaimReviewForm } from "./payment-claim-review-form";

export const instant = false;

export default async function InvoicesPage({
  searchParams,
}: PageProps<"/finance/invoices">) {
  const params = await searchParams;
  if (params.year !== undefined && typeof params.year !== "string") {
    throw new Error("Choose exactly one invoice year.");
  }
  const year = params.year ?? String(new Date().getFullYear());
  if (!/^\d{4}$/.test(year)) {
    throw new Error("Choose a valid invoice year.");
  }

  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading invoices...</p>}>
      <InvoicesContent year={year} />
    </Suspense>
  );
}

async function InvoicesContent({ year }: { year: string }) {
  await io();
  if (!isPhase7Enabled()) notFound();
  const { supabase, profile } = await requireFinanceAccess("view");
  const canCreate = await userHasFinanceAccess(profile, "full");

  const [invoiceResult, clientResult, quotationResult, claimResult] = await Promise.all([
    supabase
      .from("invoices")
      .select("id, invoice_number, client_id, status, issue_date, due_date, total, amount_paid, balance_due")
      .order("issue_date", { ascending: false })
      .limit(100),
    supabase.from("clients").select("id, company_name").order("company_name"),
    supabase
      .from("quotations")
      .select("id, quotation_number")
      .in("status", ["draft", "accepted", "sent"])
      .order("issue_date", { ascending: false })
      .limit(100),
    canCreate
      ? supabase
          .from("invoice_payment_claims")
          .select("id, invoice_id, client_id, amount, currency, payment_method, transaction_reference, note, status, created_at")
          .order("created_at", { ascending: false })
          .limit(100)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (invoiceResult.error) {
    return (
      <div className="space-y-7">
        <PageHeader eyebrow="Finance" title="Invoices" />
        <Card className="border-amber-200 bg-amber-50 p-5">
          <h2 className="font-semibold text-amber-950">Phase 7 migration pending</h2>
          <p className="mt-2 text-sm leading-6 text-amber-900">
            The invoice screen is enabled locally, but the hosted invoice tables have not been applied yet.
          </p>
        </Card>
      </div>
    );
  }
  if (clientResult.error) throw clientResult.error;
  if (quotationResult.error) throw quotationResult.error;
  if (claimResult.error) throw claimResult.error;

  const pendingClaims = claimResult.data.filter(
    (claim) => claim.status === "pending"
  );
  const attachmentsResult =
    canCreate &&
    areInvoicePaymentProofsEnabled() &&
    pendingClaims.length > 0
      ? await supabase
          .from("invoice_payment_claim_attachments")
          .select("id, claim_id, original_filename, upload_status")
          .in(
            "claim_id",
            pendingClaims.map((claim) => claim.id)
          )
      : null;
  if (attachmentsResult?.error) throw attachmentsResult.error;
  const attachmentByClaimId = new Map(
    (attachmentsResult?.data ?? [])
      .filter((attachment) => attachment.upload_status === "ready")
      .map((attachment) => [attachment.claim_id, attachment])
  );

  void profile;

  const yearInvoices = invoiceResult.data.filter((invoice) =>
    invoice.issue_date?.startsWith(year)
  );
  const invoiceTotal = yearInvoices.reduce(
    (total, invoice) => total + Number(invoice.total ?? 0),
    0
  );
  const invoicePaid = yearInvoices.reduce(
    (total, invoice) => total + Number(invoice.amount_paid ?? 0),
    0
  );
  const invoiceBalance = yearInvoices.reduce(
    (total, invoice) => total + Number(invoice.balance_due ?? 0),
    0
  );
  const overdueCount = yearInvoices.filter(
    (invoice) =>
      getInvoiceDisplayStatus(
        invoice.status,
        invoice.due_date,
        Number(invoice.balance_due)
      ) === "overdue"
  ).length;
  const outstandingInvoices = yearInvoices.filter(
    (invoice) => Number(invoice.balance_due) > 0
  );
  const clientNames = new Map(
    clientResult.data.map((client) => [client.id, client.company_name])
  );
  const money = (value: number) =>
    `USD ${value.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  return (
    <div className="finance-document-shell space-y-7">
      <nav aria-label="Finance documents" className="finance-document-tabs">
        <Link href="/finance">Dashboard</Link>
        <Link href="/finance/quotations">Quotations</Link>
        <Link aria-current="page" className="active" href="/finance/invoices">
          Invoices
        </Link>
        <Link href="/finance/payments">Payments</Link>
      </nav>
      <PageHeader
        eyebrow="Finance"
        title="Invoices"
        description="Create and track invoices, balances and overdue payments."
        actions={
          <div className="flex flex-wrap items-end gap-3">
            <form action="/finance/invoices" className="flex items-end gap-2" method="get">
              <label className="space-y-1 text-sm font-medium" htmlFor="invoice-year">
                Year
                <input
                  className="block min-h-11 w-28 rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] bg-white px-3"
                  defaultValue={year}
                  id="invoice-year"
                  name="year"
                  pattern="[0-9]{4}"
                  required
                  type="text"
                />
              </label>
              <button className="finance-action-secondary min-h-11" type="submit">
                View
              </button>
            </form>
            {canCreate && (
              <a className="finance-action-primary min-h-11" href="#create-invoice">
                New invoice
              </a>
            )}
          </div>
        }
      />
      <section
        aria-label={`Invoice totals for ${year}`}
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <Card className="finance-kpi-card">
          <p className="finance-kpi-value">{money(invoiceTotal)}</p>
          <p className="finance-kpi-label">Invoiced in {year}</p>
        </Card>
        <Card className="finance-kpi-card">
          <p className="finance-kpi-value">{money(invoicePaid)}</p>
          <p className="finance-kpi-label">Collected</p>
        </Card>
        <Card className="finance-kpi-card">
          <p className="finance-kpi-value">{money(invoiceBalance)}</p>
          <p className="finance-kpi-label">Balance due</p>
        </Card>
        <Card className="finance-kpi-card">
          <p className="finance-kpi-value">{overdueCount}</p>
          <p className="finance-kpi-label">
            Overdue invoice{overdueCount === 1 ? "" : "s"}
          </p>
        </Card>
      </section>
      {canCreate && (
        <details className="finance-create-panel" id="create-invoice">
          <summary>Create a new invoice</summary>
          <div className="mt-5">
            <InvoiceCreateForm
              clients={clientResult.data.map((client) => ({
                id: client.id,
                name: client.company_name,
              }))}
              quotations={quotationResult.data.map((quotation) => ({
                id: quotation.id,
                number: quotation.quotation_number,
              }))}
            />
          </div>
        </details>
      )}
      {pendingClaims.length > 0 && (
        <Card className="space-y-4 p-5">
          <h2 className="text-lg font-semibold">Pending payment claims</h2>
          {pendingClaims.map((claim) => {
              const invoice = invoiceResult.data.find((item) => item.id === claim.invoice_id);
              const client = clientResult.data.find((item) => item.id === claim.client_id);
              return (
                <PaymentClaimReviewForm
                  amount={Number(claim.amount)}
                  claimId={claim.id}
                  clientName={client?.company_name ?? "Client unavailable"}
                  currency={claim.currency}
                  invoiceNumber={invoice?.invoice_number ?? "Invoice unavailable"}
                  key={claim.id}
                  note={claim.note}
                  paymentMethod={claim.payment_method}
                  transactionReference={claim.transaction_reference}
                  attachmentHref={
                    attachmentByClaimId.has(claim.id)
                      ? `/api/finance/payment-claim-attachments/${attachmentByClaimId.get(claim.id)?.id}`
                      : null
                  }
                />
              );
          })}
        </Card>
      )}
      {yearInvoices.length === 0 ? (
        <EmptyState
          title={`No invoices in ${year}`}
          description="Create an invoice or choose another year."
        />
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          <Card className="finance-document-card">
            <h2 className="text-lg font-semibold">To collect</h2>
            {outstandingInvoices.length === 0 ? (
              <p className="mt-4 text-sm text-[var(--brand-muted)]">
                No invoices are waiting for payment.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="finance-document-table">
                  <thead>
                    <tr>
                      <th>Number</th>
                      <th>Client</th>
                      <th className="text-right">Balance</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {outstandingInvoices.map((invoice) => (
                      <tr key={invoice.id}>
                        <td className="font-medium">
                          <Link href={`/finance/documents/invoice/${invoice.id}/print?format=pdf&lang=en`}>
                            {invoice.invoice_number}
                          </Link>
                        </td>
                        <td>{clientNames.get(invoice.client_id) ?? "Client unavailable"}</td>
                        <td className="text-right">{money(Number(invoice.balance_due))}</td>
                        <td>
                          <StatusBadge
                            status={getInvoiceDisplayStatus(
                              invoice.status,
                              invoice.due_date,
                              Number(invoice.balance_due)
                            )}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          <Card className="finance-document-card">
            <h2 className="text-lg font-semibold">Latest documents</h2>
            <div className="mt-4 overflow-x-auto">
              <table className="finance-document-table">
                <thead>
                  <tr>
                    <th>Number</th>
                    <th>Client</th>
                    <th className="text-right">Total</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {yearInvoices.slice(0, 8).map((invoice) => (
                    <tr key={invoice.id}>
                      <td className="font-medium">
                        <Link href={`/finance/documents/invoice/${invoice.id}/print?format=pdf&lang=en`}>
                          {invoice.invoice_number}
                        </Link>
                      </td>
                      <td>{clientNames.get(invoice.client_id) ?? "Client unavailable"}</td>
                      <td className="text-right">{money(Number(invoice.total))}</td>
                      <td>
                        <StatusBadge
                          status={getInvoiceDisplayStatus(
                            invoice.status,
                            invoice.due_date,
                            Number(invoice.balance_due)
                          )}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
