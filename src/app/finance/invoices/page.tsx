import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { requireFinanceAccess } from "@/lib/finance/access";
import { userHasFinanceAccess } from "@/lib/finance/access";
import { isPhase7Enabled } from "@/lib/phase7/availability";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { InvoiceCreateForm } from "./invoice-create-form";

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

  const [invoiceResult, clientResult, quotationResult] = await Promise.all([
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

  void profile;

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Finance"
        title="Invoices"
        description="Draft and track invoices. No online payment processing is enabled."
      />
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
                    <Link className="underline" href={`/finance/documents/invoice/${invoice.id}/print`}>
                      {invoice.invoice_number}
                    </Link>
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={invoice.status} /></td>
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
