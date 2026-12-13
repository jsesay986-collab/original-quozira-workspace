import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { requireClientProfile } from "@/lib/auth/guards";
import { isPhase7Enabled } from "@/lib/phase7/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { getInvoiceDisplayStatus } from "@/lib/phase7/documents";
import { InvoiceClaimForm } from "./payment-claim-form";
import { areInvoicePaymentProofsEnabled } from "@/lib/finance/payment-proof-availability";

export const instant = false;

export default function PortalInvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ claimMessage?: string; claimSuccess?: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading invoices...</p>}>
      <PortalInvoicesContent searchParams={searchParams} />
    </Suspense>
  );
}

async function PortalInvoicesContent({
  searchParams,
}: {
  searchParams: Promise<{ claimMessage?: string; claimSuccess?: string }>;
}) {
  await io();
  if (!isPhase7Enabled()) notFound();
  const query = await searchParams;
  const profile = await requireClientProfile();
  const supabase = await createSupabaseServerClient();
  const { data: membership, error: membershipError } = await supabase
    .from("client_users")
    .select("client_id")
    .eq("user_id", profile.id)
    .maybeSingle();
  if (membershipError) throw membershipError;
  if (!membership) notFound();

  const [invoiceResult, claimResult] = await Promise.all([
    supabase
      .from("invoices")
      .select("id, invoice_number, status, issue_date, due_date, currency, total, amount_paid, balance_due")
      .eq("client_id", membership.client_id)
      .neq("status", "draft")
      .order("issue_date", { ascending: false }),
    supabase
      .from("invoice_payment_claims")
      .select("id, invoice_id, amount, currency, payment_method, payment_date, transaction_reference, status, review_note, created_at")
      .eq("client_id", membership.client_id)
      .order("created_at", { ascending: false }),
  ]);
  if (invoiceResult.error) throw invoiceResult.error;
  if (claimResult.error) throw claimResult.error;

  const invoiceItemsResult =
    invoiceResult.data.length > 0
      ? await supabase
          .from("invoice_items")
          .select("id, invoice_id, description, quantity, unit_price, line_total, sort_order")
          .in(
            "invoice_id",
            invoiceResult.data.map((invoice) => invoice.id)
          )
          .order("sort_order")
      : null;
  if (invoiceItemsResult?.error) throw invoiceItemsResult.error;

  const attachmentResult =
    areInvoicePaymentProofsEnabled() && claimResult.data.length > 0
      ? await supabase
          .from("invoice_payment_claim_attachments")
          .select("id, claim_id, original_filename, upload_status")
          .in(
            "claim_id",
            claimResult.data.map((claim) => claim.id)
          )
      : null;
  if (attachmentResult?.error) throw attachmentResult.error;

  const itemsByInvoice = new Map<
    string,
    NonNullable<typeof invoiceItemsResult>["data"]
  >();
  for (const item of invoiceItemsResult?.data ?? []) {
    const items = itemsByInvoice.get(item.invoice_id) ?? [];
    items.push(item);
    itemsByInvoice.set(item.invoice_id, items);
  }

  const claimsByInvoice = new Map<string, typeof claimResult.data>();
  for (const claim of claimResult.data ?? []) {
    const claims = claimsByInvoice.get(claim.invoice_id) ?? [];
    claims.push(claim);
    claimsByInvoice.set(claim.invoice_id, claims);
  }
  const attachmentByClaimId = new Map(
    (attachmentResult?.data ?? [])
      .filter((attachment) => attachment.upload_status === "ready")
      .map((attachment) => [attachment.claim_id, attachment])
  );

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Billing"
        title="Invoices"
        description="View unpaid invoices and submit a payment reference for Finance approval."
      />
      {query.claimMessage && (
        <div aria-live="polite" role="status">
          <Card
            className={
              query.claimSuccess === "true"
                ? "border-emerald-200 bg-emerald-50 text-emerald-950"
                : "border-amber-200 bg-amber-50 text-amber-950"
            }
          >
            {query.claimMessage}
          </Card>
        </div>
      )}
      <div>
        <a
          className="inline-flex min-h-10 items-center rounded-lg border border-zinc-300 px-3 text-sm font-medium underline"
          href="/api/portal/invoices/statement"
        >
          Download invoice statement (CSV)
        </a>
      </div>
      {(invoiceResult.data ?? []).length === 0 ? (
        <EmptyState
          title="No invoices"
          description="Invoices issued to your company will appear here."
        />
      ) : (
        <section className="space-y-4">
          {invoiceResult.data.map((invoice) => {
            const claims = claimsByInvoice.get(invoice.id) ?? [];
            const items = itemsByInvoice.get(invoice.id) ?? [];
            const canClaim = invoice.status !== "paid" &&
              invoice.status !== "void" &&
              Number(invoice.balance_due) > 0;
            return (
              <Card className="space-y-5 p-5" key={invoice.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold">{invoice.invoice_number}</h2>
                    <p className="mt-1 text-sm text-zinc-600">
                      Issued {invoice.issue_date} · Due {invoice.due_date}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge
                      status={getInvoiceDisplayStatus(
                        invoice.status,
                        invoice.due_date,
                        Number(invoice.balance_due)
                      )}
                    />
                    <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      <span className="text-zinc-600">Download PDF:</span>
                      {[
                        ["en", "English"],
                        ["fr", "Français"],
                        ["es", "Español"],
                        ["pt", "Português"],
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
                </div>
                <dl className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-zinc-500">Total</dt>
                    <dd className="mt-1 font-semibold">
                      {invoice.currency} {Number(invoice.total).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-zinc-500">Paid</dt>
                    <dd className="mt-1 font-semibold">
                      {invoice.currency} {Number(invoice.amount_paid).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-zinc-500">Balance</dt>
                    <dd className="mt-1 font-semibold">
                      {invoice.currency} {Number(invoice.balance_due).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </dd>
                  </div>
                </dl>
                {items.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[32rem] text-left text-sm">
                      <thead>
                        <tr className="border-b border-zinc-200 text-zinc-500">
                          <th className="py-2 pr-4 font-medium">Description</th>
                          <th className="py-2 pr-4 text-right font-medium">Hours / quantity</th>
                          <th className="py-2 pr-4 text-right font-medium">Rate</th>
                          <th className="py-2 text-right font-medium">Line total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((item) => (
                          <tr className="border-b border-zinc-100" key={item.id}>
                            <td className="py-2 pr-4">{item.description}</td>
                            <td className="py-2 pr-4 text-right">
                              {Number(item.quantity).toLocaleString(undefined, {
                                maximumFractionDigits: 2,
                              })}
                            </td>
                            <td className="py-2 pr-4 text-right">
                              {invoice.currency} {Number(item.unit_price).toFixed(2)}
                            </td>
                            <td className="py-2 text-right">
                              {invoice.currency} {Number(item.line_total).toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {claims.length > 0 && (
                  <div className="rounded-lg bg-zinc-50 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                      Payment claims
                    </p>
                    <ul className="mt-2 space-y-2">
                      {claims.map((claim) => (
                        <li className="text-sm text-zinc-700" key={claim.id}>
                          {claim.currency} {Number(claim.amount).toFixed(2)} · {claim.transaction_reference} · <strong>{claim.status}</strong>
                          {claim.review_note && ` — ${claim.review_note}`}
                          {attachmentByClaimId.has(claim.id) && (
                            <>
                              {" · "}
                              <a
                                className="underline"
                                href={`/api/finance/payment-claim-attachments/${attachmentByClaimId.get(claim.id)?.id}`}
                              >
                                View payment proof
                              </a>
                            </>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {canClaim && (
                  <InvoiceClaimForm
                    invoiceId={invoice.id}
                    balanceDue={Number(invoice.balance_due)}
                    currency={invoice.currency}
                    allowProofUpload={areInvoicePaymentProofsEnabled()}
                  />
                )}
              </Card>
            );
          })}
        </section>
      )}
    </div>
  );
}
