import Link from "next/link";
import { io } from "next/cache";
import { requireFinanceAccess } from "@/lib/finance/access";
import { isFinanceSoftDeleteEnabled } from "@/lib/finance/availability";
import { isLedgerEnabled } from "@/lib/finance/ledger-availability";
import { isBankAccountsEnabled } from "@/lib/finance/bank-availability";
import { Card, EmptyState, PageHeader } from "@/components/ui";

type ReportsPageProps = PageProps<"/finance/reports">;

function money(cents: number, currency: string) {
  return `${(cents / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;
}

export default async function FinanceReportsPage({
  searchParams,
}: ReportsPageProps) {
  await io();
  const params = await searchParams;
  const yearParam =
    typeof params.year === "string" && /^\d{4}$/.test(params.year)
      ? Number(params.year)
      : new Date().getFullYear();
  const { supabase } = await requireFinanceAccess("view");
  const softDelete = isFinanceSoftDeleteEnabled();
  const ledgerEnabled = isLedgerEnabled();
  const bankEnabled = isBankAccountsEnabled();

  const [invoicesResult, expensesResult, bankResult, agingResult, trialResult] =
    await Promise.all([
      supabase
        .from("invoices")
        .select("issue_date, total, currency, status")
        .gte("issue_date", `${yearParam}-01-01`)
        .lte("issue_date", `${yearParam}-12-31`)
        .limit(10000),
      supabase
        .from("expenses")
        .select("expense_date, amount, currency, status, deleted_at")
        .gte("expense_date", `${yearParam}-01-01`)
        .lte("expense_date", `${yearParam}-12-31`)
        .limit(10000),
      bankEnabled
        ? supabase
            .from("bank_accounts")
            .select("id, name, currency, current_balance, is_active")
            .eq("is_active", true)
        : Promise.resolve({ data: [], error: null }),
      supabase.rpc("finance_ar_aging", {}),
      ledgerEnabled
        ? supabase.rpc("ledger_trial_balance", {})
        : Promise.resolve({ data: [], error: null }),
    ]);

  if (invoicesResult.error) throw invoicesResult.error;
  if (expensesResult.error) throw expensesResult.error;
  if (bankResult.error) throw bankResult.error;
  if (agingResult.error) throw agingResult.error;
  if (trialResult.error) throw trialResult.error;

  const invoices = invoicesResult.data;
  const expenses = expensesResult.data;
  const bankAccounts = bankResult.data ?? [];
  const aging = agingResult.data ?? [];
  const trialBalance = trialResult.data ?? [];

  // Profit & loss: revenue (issued invoices) vs expenses, per currency per month.
  type MonthTotals = { revenue: number; expense: number };
  const pl = new Map<string, MonthTotals>();
  const ensure = (key: string) => {
    const entry = pl.get(key) ?? { revenue: 0, expense: 0 };
    pl.set(key, entry);
    return entry;
  };
  for (const invoice of invoices) {
    if (
      invoice.status !== "sent" &&
      invoice.status !== "partial" &&
      invoice.status !== "paid"
    ) {
      continue;
    }
    const key = `${invoice.issue_date.slice(0, 7)}:${invoice.currency}`;
    ensure(key).revenue += Math.round(invoice.total * 100);
  }
  for (const expense of expenses) {
    if (expense.status !== "active") continue;
    if (softDelete && expense.deleted_at !== null) continue;
    const key = `${expense.expense_date.slice(0, 7)}:${expense.currency}`;
    ensure(key).expense += Math.round(expense.amount * 100);
  }

  const plRows = [...pl.entries()]
    .map(([key, totals]) => {
      const [month, currency] = key.split(":");
      return { month, currency, ...totals };
    })
    .sort((a, b) => a.month.localeCompare(b.month) || a.currency.localeCompare(b.currency));

  // AR aging buckets.
  const bucketOrder = ["current", "1-30", "31-60", "61-90", "90+"];
  const agingTotals = new Map<string, number>();
  for (const row of aging) {
    const key = `${row.bucket}:${row.currency}`;
    agingTotals.set(key, (agingTotals.get(key) ?? 0) + Math.round(row.balance_due * 100));
  }

  // Cash position.
  const cashByCurrency = new Map<string, number>();
  for (const account of bankAccounts) {
    cashByCurrency.set(
      account.currency,
      (cashByCurrency.get(account.currency) ?? 0) +
        Math.round(account.current_balance * 100)
    );
  }

  const yearOptions = [yearParam + 1, yearParam, yearParam - 1];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Finance"
        title="Financial reports"
        description="Reports are computed from recorded invoices, expenses, bank accounts, the ledger and receivables aging. Amounts stay separated by currency."
        actions={
          <form action="/finance/reports" method="get" className="flex items-end gap-3">
            <label className="space-y-2 text-sm font-medium" htmlFor="report-year">
              Year
              <select
                className="block min-h-11 rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] bg-white px-3 py-2"
                defaultValue={yearParam}
                id="report-year"
                name="year"
              >
                {yearOptions.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </label>
            <button className="min-h-11 rounded-[var(--brand-radius-sm)] bg-[var(--brand-blue)] px-4 text-sm font-medium text-white">
              View
            </button>
          </form>
        }
      />

      <section aria-label="Profit and loss" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Profit &amp; loss — {yearParam}</h2>
          <Link href="/finance/export" className="text-sm font-medium text-blue-600 hover:underline">
            Export CSV
          </Link>
        </div>
        {plRows.length === 0 ? (
          <EmptyState title="No activity" description={`No invoices or expenses recorded for ${yearParam}.`} />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
            <table className="min-w-full divide-y divide-zinc-200 text-sm">
              <thead className="bg-zinc-50 text-left text-xs font-medium uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="px-4 py-3">Month</th>
                  <th className="px-4 py-3">Currency</th>
                  <th className="px-4 py-3 text-right">Revenue</th>
                  <th className="px-4 py-3 text-right">Expenses</th>
                  <th className="px-4 py-3 text-right">Net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {plRows.map((row) => {
                  const net = row.revenue - row.expense;
                  return (
                    <tr key={`${row.month}-${row.currency}`}>
                      <td className="px-4 py-3 text-zinc-900">
                        {new Date(`${row.month}-01T00:00:00Z`).toLocaleString("en", {
                          month: "long",
                          year: "numeric",
                          timeZone: "UTC",
                        })}
                      </td>
                      <td className="px-4 py-3 text-zinc-700">{row.currency}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {money(row.revenue, row.currency)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {money(row.expense, row.currency)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right tabular-nums font-medium ${
                          net < 0 ? "text-red-700" : "text-emerald-700"
                        }`}
                      >
                        {money(net, row.currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-label="Cash position" className="space-y-3">
          <h2 className="text-lg font-semibold">Cash position</h2>
          {bankAccounts.length === 0 ? (
            <Card className="p-5">
              <p className="text-sm text-zinc-600">
                No active bank accounts.{" "}
                <Link href="/finance/bank" className="text-blue-600 hover:underline">
                  Set up bank accounts
                </Link>
                .
              </p>
            </Card>
          ) : (
            <Card className="p-5">
              <ul className="space-y-2">
                {bankAccounts.map((account) => (
                  <li key={account.id} className="flex justify-between text-sm">
                    <span className="text-zinc-700">{account.name}</span>
                    <span className="tabular-nums font-medium">
                      {money(Math.round(account.current_balance * 100), account.currency)}
                    </span>
                  </li>
                ))}
                {[...cashByCurrency.entries()].map(([currency, cents]) => (
                  <li key={currency} className="flex justify-between border-t border-zinc-100 pt-2 text-sm font-semibold">
                    <span>Total {currency}</span>
                    <span className="tabular-nums">{money(cents, currency)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>

        <section aria-label="Receivables aging" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Receivables aging</h2>
            <Link href="/finance/aging" className="text-sm font-medium text-blue-600 hover:underline">
              Detail
            </Link>
          </div>
          {aging.length === 0 ? (
            <Card className="p-5">
              <p className="text-sm text-zinc-600">No outstanding receivables.</p>
            </Card>
          ) : (
            <Card className="p-5">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-zinc-500">
                    <th className="py-1">Bucket</th>
                    {agingTotalsKeys(agingTotals).map((c) => (
                      <th key={c} className="py-1 text-right">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {bucketOrder.map((bucket) => {
                    const currencies = agingTotalsKeys(agingTotals);
                    return (
                      <tr key={bucket} className="border-t border-zinc-100">
                        <td className="py-1.5 text-zinc-700">{bucket}</td>
                        {currencies.map((currency) => (
                          <td key={currency} className="py-1.5 text-right tabular-nums">
                            {money(
                              agingTotals.get(`${bucket}:${currency}`) ?? 0,
                              currency
                            )}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                  <tr className="border-t-2 border-zinc-200 font-semibold">
                    <td className="py-1.5">Total</td>
                    {agingTotalsKeys(agingTotals).map((currency) => {
                      const total = bucketOrder.reduce(
                        (sum, b) =>
                          sum + (agingTotals.get(`${b}:${currency}`) ?? 0),
                        0
                      );
                      return (
                        <td key={currency} className="py-1.5 text-right tabular-nums">
                          {money(total, currency)}
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
              <p className="mt-3 text-xs text-zinc-500">
                {aging.length} open invoice{aging.length === 1 ? "" : "s"} ·{" "}
                {agingTotalsKeys(agingTotals)
                  .map((currency) =>
                    money(
                      bucketOrder.reduce(
                        (sum, b) =>
                          sum + (agingTotals.get(`${b}:${currency}`) ?? 0),
                        0
                      ),
                      currency
                    )
                  )
                  .join(" · ")}
              </p>
            </Card>
          )}
        </section>
      </div>

      {ledgerEnabled && trialBalance.length > 0 && (
        <section aria-label="Trial balance" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Trial balance</h2>
            <Link href="/finance/ledger" className="text-sm font-medium text-blue-600 hover:underline">
              General ledger
            </Link>
          </div>
          <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
            <table className="min-w-full divide-y divide-zinc-200 text-sm">
              <thead className="bg-zinc-50 text-left text-xs font-medium uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Account</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Debit</th>
                  <th className="px-4 py-3 text-right">Credit</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {trialBalance.map((row) => (
                  <tr key={row.ledger_account_id}>
                    <td className="px-4 py-2.5 text-zinc-500">{row.account_code}</td>
                    <td className="px-4 py-2.5 font-medium text-zinc-900">
                      {row.account_name}
                    </td>
                    <td className="px-4 py-2.5 text-zinc-700">{row.account_type}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {row.debit_total.toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {row.credit_total.toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-medium">
                      {row.balance.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function agingTotalsKeys(map: Map<string, number>) {
  return [...new Set([...map.keys()].map((key) => key.split(":")[1]))].sort();
}
