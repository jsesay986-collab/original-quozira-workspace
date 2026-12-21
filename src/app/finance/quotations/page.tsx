import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { requireFinanceAccess } from "@/lib/finance/access";
import { isPhase7Enabled } from "@/lib/phase7/availability";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { QuotationCreateForm } from "./quotation-create-form";

export const instant = false;

export default async function QuotationsPage({
  searchParams,
}: PageProps<"/finance/quotations">) {
  const params = await searchParams;
  if (params.year !== undefined && typeof params.year !== "string") {
    throw new Error("Choose exactly one quotation year.");
  }
  const year = params.year ?? String(new Date().getFullYear());
  if (!/^\d{4}$/.test(year)) {
    throw new Error("Choose a valid quotation year.");
  }

  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading quotations...</p>}>
      <QuotationsContent year={year} />
    </Suspense>
  );
}

async function QuotationsContent({ year }: { year: string }) {
  await io();
  if (!isPhase7Enabled()) notFound();
  const { supabase } = await requireFinanceAccess("view");
  const canCreate = (await requireFinanceAccess("full")).profile.role !== "client";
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

  const yearQuotations = quotationResult.data.filter((quotation) =>
    quotation.issue_date?.startsWith(year)
  );
  const quotationTotal = yearQuotations.reduce(
    (total, quotation) => total + Number(quotation.total ?? 0),
    0
  );
  const pendingCount = yearQuotations.filter(
    (quotation) => quotation.status === "sent" || quotation.status === "draft"
  ).length;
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
        <Link aria-current="page" className="active" href="/finance/quotations">
          Quotations
        </Link>
        <Link href="/finance/invoices">Invoices</Link>
        <Link href="/finance/payments">Payments</Link>
      </nav>
      <PageHeader
        eyebrow="Finance"
        title="Quotations"
        description="Create and track client quotations and estimates."
        actions={
          <div className="flex flex-wrap items-end gap-3">
            <form action="/finance/quotations" className="flex items-end gap-2" method="get">
              <label className="space-y-1 text-sm font-medium" htmlFor="quotation-year">
                Year
                <input
                  className="block min-h-11 w-28 rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] bg-white px-3"
                  defaultValue={year}
                  id="quotation-year"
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
              <a className="finance-action-primary min-h-11" href="#create-quotation">
                New quotation
              </a>
            )}
          </div>
        }
      />
      <section
        aria-label={`Quotation totals for ${year}`}
        className="grid gap-4 sm:grid-cols-3"
      >
        <Card className="finance-kpi-card">
          <p className="finance-kpi-value">{yearQuotations.length}</p>
          <p className="finance-kpi-label">Quotations in {year}</p>
        </Card>
        <Card className="finance-kpi-card">
          <p className="finance-kpi-value">{pendingCount}</p>
          <p className="finance-kpi-label">Waiting for a response</p>
        </Card>
        <Card className="finance-kpi-card">
          <p className="finance-kpi-value">{money(quotationTotal)}</p>
          <p className="finance-kpi-label">Estimated total</p>
        </Card>
      </section>
      {canCreate && (
        <details className="finance-create-panel" id="create-quotation">
          <summary>Create a new quotation</summary>
          <div className="mt-5">
            <QuotationCreateForm
              canCreate={canCreate}
              clients={clientResult.data.map((client) => ({
                id: client.id,
                name: client.company_name,
              }))}
            />
          </div>
        </details>
      )}
      {yearQuotations.length === 0 ? (
        <EmptyState
          title={`No quotations in ${year}`}
          description="Create a quotation or choose another year."
        />
      ) : (
        <Card className="finance-document-card">
          <h2 className="text-lg font-semibold">Latest quotations</h2>
          <div className="mt-4 overflow-x-auto">
          <table className="finance-document-table">
            <thead>
              <tr>
                <th>Number</th>
                <th>Client</th>
                <th>Status</th>
                <th>Issued</th>
                <th>Expires</th>
                <th className="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {yearQuotations.map((quotation) => (
                <tr key={quotation.id}>
                  <td className="font-medium">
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
                  <td>{clientNames.get(quotation.client_id) ?? "Client unavailable"}</td>
                  <td><StatusBadge status={quotation.status} /></td>
                  <td>{quotation.issue_date}</td>
                  <td>{quotation.expiry_date}</td>
                  <td className="text-right">
                    {money(Number(quotation.total))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </Card>
      )}
    </div>
  );
}
