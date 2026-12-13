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

export default function InvoicesPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading invoices...</p>}>
      <InvoicesContent />
    </Suspense>
  );
}

async function InvoicesContent() {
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
          .select("id, invoice_id, client_id, amount, currency, payment_method, payment_date, transaction_reference, note, status, created_at")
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
  if (clientResult.error || quotationResult.error || claimResult.error) {
    console.error("Invoice support data unavailable", {
      clientCode: clientResult.error?.code,
      quotationCode: quotationResult.error?.code,
      claimCode: claimResult.error?.code,
    });
    return (
      <div className="space-y-7">
        <PageHeader eyebrow="Finance" title="Invoices" />
        <Card className="border-amber-200 bg-amber-50 p-5">
          <h2 className="font-semibold text-amber-950">
            Invoice data unavailable
          </h2>
          <p className="mt-2 text-sm leading-6 text-amber-900">
            The hosted client, quotation or payment-claim migration could not be
            read. No invoice or payment claim was changed.
          </p>
        </Card>
      </div>
    );
  }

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
  if (attachmentsResult?.error) {
    console.error("Invoice payment proof list unavailable", {
      code: attachmentsResult.error.code,
    });
  }
  const attachmentByClaimId = new Map(
    (attachmentsResult?.data ?? [])
      .filter((attachment) => attachment.upload_status === "ready")
      .map((attachment) => [attachment.claim_id, attachment])
  );

  void profile;

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Finance"
        title="Invoices"
        description="Draft and track invoices. No online payment processing is enabled."
      />
      {canCreate && (
        <a
          className="inline-flex min-h-10 items-center rounded-lg border border-zinc-300 px-3 text-sm font-medium underline"
          href="/api/finance/invoices/statement"
        >
          Download invoice statement (CSV)
        </a>
      )}
      {canCreate && (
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
                  paymentDate={claim.payment_date}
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
      {invoiceResult.data.length === 0 ? (
        <EmptyState
          title="No invoices"
          description="Create the first invoice when this module is approved for use."
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 text-xs uppercase tracking-wide text-zinc-500">
              <tr>
                <th className="px-4 py-3">Number</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Issued</th>
                <th className="px-4 py-3">Due</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Balance</th>
              </tr>
            </thead>
            <tbody>
              {invoiceResult.data.map((invoice) => (
                <tr className="border-b border-zinc-100 last:border-0" key={invoice.id}>
                  <td className="px-4 py-3 font-medium">
                    <div className="space-y-1">
                      <Link className="underline" href={`/finance/documents/invoice/${invoice.id}/print?format=pdf&lang=en`}>
                        {invoice.invoice_number}
                      </Link>
                      <div className="flex flex-wrap gap-2 text-xs font-normal">
                        {[
                          ["en", "EN"],
                          ["fr", "FR"],
                          ["es", "ES"],
                          ["pt", "PT"],
                        ].map(([lang, label]) => (
                          <Link
                            className="text-blue-800 underline"
                            href={`/finance/documents/invoice/${invoice.id}/print?format=pdf&lang=${lang}`}
                            key={lang}
                          >
                            {label}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      status={getInvoiceDisplayStatus(
                        invoice.status,
                        invoice.due_date,
                        Number(invoice.balance_due)
                      )}
                    />
                  </td>
                  <td className="px-4 py-3">{invoice.issue_date}</td>
                  <td className="px-4 py-3">{invoice.due_date}</td>
                  <td className="px-4 py-3 text-right">
                    USD {Number(invoice.total).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </td>
                  <td className="px-4 py-3 text-right">
                    USD {Number(invoice.balance_due).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
