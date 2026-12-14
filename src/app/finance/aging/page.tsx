import { io } from "next/cache";
import { notFound } from "next/navigation";
import { requireFinanceAccess } from "@/lib/finance/access";
import { isBankAccountsEnabled } from "@/lib/finance/bank-availability";
import { getArAging, type ArAgingRow } from "@/lib/finance/data";

const bucketOrder = ["current", "1-30", "31-60", "61-90", "90+"] as const;
const bucketLabels: Record<string, string> = {
  current: "Current",
  "1-30": "1–30 days",
  "31-60": "31–60 days",
  "61-90": "61–90 days",
  "90+": "90+ days",
};

type AgingPageProps = PageProps<"/finance/aging">;

export default async function ArAgingPage({ searchParams }: AgingPageProps) {
  const params = await searchParams;
  await io();
  if (!isBankAccountsEnabled()) notFound();

  const { supabase } = await requireFinanceAccess("view");
  const asOfDate =
    typeof params.as_of === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.as_of)
      ? params.as_of
      : new Date().toISOString().slice(0, 10);

  const rows = await getArAging(supabase, asOfDate);
  const currencies = [...new Set(rows.map((row) => row.currency))].sort();

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Finance
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Receivables aging
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
          Open invoice balances grouped by days past due as of the selected
          date. Amounts are never mixed across currencies.
        </p>
      </header>

      <form
        action="/finance/aging"
        method="get"
        className="flex flex-wrap items-end gap-3"
      >
        <label className="space-y-2 text-sm font-medium">
          As of date
          <input
            className="rounded-lg border border-zinc-300 px-3 py-2"
            defaultValue={asOfDate}
            name="as_of"
            type="date"
          />
        </label>
        <button className="min-h-10 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-700">
          Update report
        </button>
      </form>

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600">
          No open receivables as of {asOfDate}.
        </p>
      ) : (
        currencies.map((currency) => (
          <CurrencySection
            asOfDate={asOfDate}
            currency={currency}
            key={currency}
            rows={rows.filter((row) => row.currency === currency)}
          />
        ))
      )}
    </div>
  );
}

function CurrencySection({
  asOfDate,
  currency,
  rows,
}: {
  asOfDate: string;
  currency: string;
  rows: ArAgingRow[];
}) {
  const totals = new Map<string, number>();
  const byClient = new Map<string, { name: string; total: number }>();
  for (const row of rows) {
    totals.set(row.bucket, (totals.get(row.bucket) ?? 0) + row.balance_due);
    const client = byClient.get(row.client_id) ?? {
      name: row.client_name,
      total: 0,
    };
    client.total += row.balance_due;
    byClient.set(row.client_id, client);
  }
  const grandTotal = rows.reduce((sum, row) => sum + row.balance_due, 0);

  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">{currency}</h2>
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {bucketOrder.map((bucket) => (
          <div
            className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm"
            key={bucket}
          >
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
              {bucketLabels[bucket]}
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums">
              {(totals.get(bucket) ?? 0).toFixed(2)}
            </p>
          </div>
        ))}
        <div className="rounded-2xl border border-zinc-900 bg-zinc-900 p-4 text-white shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-300">
            Total outstanding
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {grandTotal.toFixed(2)}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-semibold">By client</h3>
          <ul className="mt-3 divide-y divide-zinc-100">
            {[...byClient.entries()]
              .sort((a, b) => b[1].total - a[1].total)
              .map(([clientId, client]) => (
                <li
                  className="flex items-center justify-between py-2 text-sm"
                  key={clientId}
                >
                  <span>{client.name}</span>
                  <span className="font-semibold tabular-nums">
                    {client.total.toFixed(2)}
                  </span>
                </li>
              ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-semibold">Invoice detail</h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
                  <th className="py-2 pr-3 font-medium">Invoice</th>
                  <th className="py-2 pr-3 font-medium">Client</th>
                  <th className="py-2 pr-3 font-medium">Due</th>
                  <th className="py-2 pr-3 text-right font-medium">Balance</th>
                  <th className="py-2 font-medium">Bucket</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr className="border-b border-zinc-100" key={row.invoice_id}>
                    <td className="py-2 pr-3 font-medium">
                      {row.invoice_number}
                    </td>
                    <td className="py-2 pr-3">{row.client_name}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      {row.due_date}
                      {row.days_overdue > 0 && (
                        <span className="ml-1 text-xs text-zinc-500">
                          ({row.days_overdue}d)
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {row.balance_due.toFixed(2)}
                    </td>
                    <td className="py-2">
                      {bucketLabels[row.bucket] ?? row.bucket}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-zinc-500">As of {asOfDate}</p>
        </div>
      </div>
    </section>
  );
}
