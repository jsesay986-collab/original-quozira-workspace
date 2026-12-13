import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { requireFinanceAccess } from "@/lib/finance/access";
import { isPhase7Enabled } from "@/lib/phase7/availability";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { QuotationCreateForm } from "./quotation-create-form";

export const instant = false;

export default function QuotationsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading quotations...</p>}>
      <QuotationsContent />
    </Suspense>
  );
}

async function QuotationsContent() {
  await io();
  if (!isPhase7Enabled()) notFound();
  const { supabase } = await requireFinanceAccess("view");
  const [quotationResult, clientResult] = await Promise.all([
    supabase
      .from("quotations")
      .select("id, quotation_number, client_id, status, issue_date, expiry_date, total")
      .order("issue_date", { ascending: false })
      .limit(100),
    supabase.from("clients").select("id, company_name").order("company_name"),
  ]);
  if (quotationResult.error) {
    return (
      <div className="space-y-7">
        <PageHeader eyebrow="Finance" title="Quotations" />
        <Card className="border-amber-200 bg-amber-50 p-5">
          <h2 className="font-semibold text-amber-950">Phase 7 migration pending</h2>
          <p className="mt-2 text-sm leading-6 text-amber-900">
            The quotation screen is enabled locally, but the hosted quotation tables have not been applied yet.
          </p>
        </Card>
      </div>
    );
  }
  if (clientResult.error) {
    return (
      <div className="space-y-7">
        <PageHeader eyebrow="Finance" title="Quotations" />
        <Card className="border-amber-200 bg-amber-50 p-5">
          <h2 className="font-semibold text-amber-950">Client data unavailable</h2>
          <p className="mt-2 text-sm leading-6 text-amber-900">
            The client list could not be loaded. No quotation was created.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Finance"
        title="Quotations"
        description="Create and track client quotations. A saved quotation is sent to the client workspace."
      />
      <QuotationCreateForm
        canCreate={(await requireFinanceAccess("full")).profile.role !== "client"}
        clients={clientResult.data.map((client) => ({
          id: client.id,
          name: client.company_name,
        }))}
      />
      {quotationResult.data.length === 0 ? (
        <EmptyState
          title="No quotations"
          description="Create the first quotation when this module is approved for use."
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 text-xs uppercase tracking-wide text-zinc-500">
              <tr>
                <th className="px-4 py-3">Number</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Issued</th>
                <th className="px-4 py-3">Expires</th>
                <th className="px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {quotationResult.data.map((quotation) => (
                <tr className="border-b border-zinc-100 last:border-0" key={quotation.id}>
                  <td className="px-4 py-3 font-medium">
                    <div className="space-y-1">
                      <Link className="underline" href={`/finance/documents/quotation/${quotation.id}/print?format=pdf&lang=en`}>
                        {quotation.quotation_number}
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
                            href={`/finance/documents/quotation/${quotation.id}/print?format=pdf&lang=${lang}`}
                            key={lang}
                          >
                            {label}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={quotation.status} /></td>
                  <td className="px-4 py-3">{quotation.issue_date}</td>
                  <td className="px-4 py-3">{quotation.expiry_date}</td>
                  <td className="px-4 py-3 text-right">
                    USD {Number(quotation.total).toLocaleString(undefined, { minimumFractionDigits: 2 })}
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
