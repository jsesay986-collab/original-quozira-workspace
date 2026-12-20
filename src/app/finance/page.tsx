import Link from "next/link";
import { requireFinanceAccess } from "@/lib/finance/access";
import {
  currentMonth,
  getExpenseCategories,
  getExpenses,
  getMonthRange,
  getPayments,
} from "@/lib/finance/data";
import { isFinanceSoftDeleteEnabled } from "@/lib/finance/availability";
import { Card, EmptyState, PageHeader } from "@/components/ui";

type FinanceDashboardProps = PageProps<"/finance">;

export default async function FinanceDashboard({
  searchParams,
}: FinanceDashboardProps) {
  const params = await searchParams;
  if (params.month !== undefined && typeof params.month !== "string") {
    throw new Error("Choose exactly one finance month.");
  }

  const month = params.month ?? currentMonth();

  if (!/^\d{4}-\d{2}$/.test(month)) {
    throw new Error("Choose a valid calendar month.");
  }

  const range = getMonthRange(month);
  const { supabase } = await requireFinanceAccess("view");
  const softDeleteEnabled = isFinanceSoftDeleteEnabled();
  const [payments, expenses, categories] = await Promise.all([
    getPayments(supabase, range.from, range.through),
    getExpenses(supabase, range.from, range.through),
    getExpenseCategories(supabase),
  ]);

  const totals = new Map<string, { incomeCents: number; expenseCents: number }>();
  const categoryTotals = new Map<
    string,
    { currency: string; name: string; totalCents: number }
  >();
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
  const recentTransactions: {
    id: string;
    date: string;
    label: string;
    kind: "Payment" | "Expense";
    amount: number;
    currency: string;
  }[] = [
    ...payments
      .filter(
        (payment) =>
          payment.status === "active" &&
          (!softDeleteEnabled || payment.deleted_at === null)
      )
      .map((payment) => ({
        id: payment.id,
        date: payment.received_on,
        label: payment.invoice_reference || "Payment received",
        kind: "Payment" as const,
        amount: payment.amount,
        currency: payment.currency,
      })),
    ...expenses
      .filter(
        (expense) =>
          expense.status === "active" &&
          (!softDeleteEnabled || expense.deleted_at === null)
      )
      .map((expense) => ({
        id: expense.id,
        date: expense.expense_date,
        label: expense.payee,
        kind: "Expense" as const,
        amount: expense.amount,
        currency: expense.currency,
      })),
  ]
    .sort((left, right) => right.date.localeCompare(left.date))
    .slice(0, 8);
  for (const payment of payments) {
    if (
      payment.status !== "active" ||
      (softDeleteEnabled && payment.deleted_at !== null)
    ) {
      continue;
    }

    const total = totals.get(payment.currency) ?? {
      incomeCents: 0,
      expenseCents: 0,
    };
    total.incomeCents += Math.round(payment.amount * 100);
    totals.set(payment.currency, total);
  }

  for (const expense of expenses) {
    if (
      expense.status !== "active" ||
      (softDeleteEnabled && expense.deleted_at !== null)
    ) {
      continue;
    }

    const total = totals.get(expense.currency) ?? {
      incomeCents: 0,
      expenseCents: 0,
    };
    total.expenseCents += Math.round(expense.amount * 100);
    totals.set(expense.currency, total);

    const categoryKey = `${expense.currency}:${expense.category_id}`;
    const category = categoryTotals.get(categoryKey) ?? {
      currency: expense.currency,
      name: categoryNames.get(expense.category_id) ?? "Unlisted category",
      totalCents: 0,
    };
    category.totalCents += Math.round(expense.amount * 100);
    categoryTotals.set(categoryKey, category);
  }

  const categoryRows = [...categoryTotals.values()].sort(
    (a, b) => a.currency.localeCompare(b.currency) || a.name.localeCompare(b.name)
  );
  const maxCategoryByCurrency = new Map<string, number>();
  for (const category of categoryRows) {
    maxCategoryByCurrency.set(
      category.currency,
      Math.max(maxCategoryByCurrency.get(category.currency) ?? 0, category.totalCents)
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Finance"
        title="Monthly summary"
        description="A record-keeping companion to the company's Excel accounting. Each currency is totaled separately; different currencies are never added together."
        actions={
          <form action="/finance" className="flex items-end gap-3" method="get">
            <label className="space-y-2 text-sm font-medium" htmlFor="finance-month">
              Month
              <input
                className="block min-h-11 rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] bg-white px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
                defaultValue={month}
                id="finance-month"
                name="month"
                required
                type="month"
              />
            </label>
            <button className="min-h-11 rounded-[var(--brand-radius-sm)] bg-[var(--brand-blue)] px-4 text-sm font-medium text-white shadow-sm transition hover:bg-[var(--brand-blue-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] motion-reduce:transition-none">
              View
            </button>
          </form>
        }
      />

      <section aria-label="Totals by currency" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[...totals.entries()].sort(([left], [right]) => left.localeCompare(right)).map(
          ([currency, total]) => (
            <Card
              className="p-5"
              key={currency}
            >
              <h2 className="text-lg font-semibold">{currency}</h2>
              <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
                <Metric
                  label="Income"
                  value={total.incomeCents / 100}
                  currency={currency}
                />
                <Metric
                  label="Expenses"
                  value={total.expenseCents / 100}
                  currency={currency}
                />
                <Metric
                  label="Profit"
                  value={(total.incomeCents - total.expenseCents) / 100}
                  currency={currency}
                />
              </dl>
            </Card>
          )
        )}
        {totals.size === 0 && (
          <EmptyState
            title="No activity for this month"
            description={`No active payment or expense records were found for ${month}.`}
          />
        )}
      </section>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Expenses by category</h2>
            <p className="mt-1 text-sm text-zinc-600">
              Category totals remain separated by currency.
            </p>
          </div>
          <Link className="text-sm font-medium underline" href="/finance/expenses">
            View expenses
          </Link>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="border-b border-zinc-200 text-zinc-600">
              <tr>
                <th className="py-2 pr-4 font-medium">Category</th>
                <th className="py-2 pr-4 font-medium">Currency</th>
                <th className="py-2 pr-4 font-medium">Relative total</th>
                <th className="py-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {categoryRows.map((category) => {
                const maxForCurrency = maxCategoryByCurrency.get(category.currency) ?? 0;
                const percentage =
                  maxForCurrency > 0
                    ? Math.round((category.totalCents / maxForCurrency) * 100)
                    : 0;
                return (
                  <tr className="border-b border-zinc-100 transition-colors hover:bg-slate-50" key={`${category.currency}-${category.name}`}>
                    <td className="py-3 pr-4">{category.name}</td>
                    <td className="py-3 pr-4">{category.currency}</td>
                    <td className="py-3 pr-4">
                      <div
                        aria-label={`${category.name}: ${percentage}% of the highest expense category in ${category.currency}`}
                        className="h-2 w-full min-w-24 overflow-hidden rounded-full bg-slate-100"
                        role="img"
                      >
                        <div
                          className="h-full rounded-full bg-[var(--brand-blue)]"
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-3 text-right tabular-nums">
                      {(category.totalCents / 100).toFixed(2)}
                    </td>
                  </tr>
                );
              })}
              {categoryTotals.size === 0 && (
                <tr>
                  <td className="py-4 text-zinc-600" colSpan={4}>
                    No active expenses in this month.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Recent transactions</h2>
            <p className="mt-1 text-sm text-zinc-600">
              Active entries from {month}; amounts are shown in their recorded currencies.
            </p>
          </div>
          <Link className="text-sm font-medium underline" href="/finance/payments">
            View payments
          </Link>
        </div>
        {recentTransactions.length === 0 ? (
          <p className="mt-4 text-sm text-zinc-600">
            No active transactions were recorded for this month.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-zinc-100">
            {recentTransactions.map((transaction) => (
              <li
                className="flex flex-wrap items-center justify-between gap-3 py-3"
                key={`${transaction.kind}:${transaction.id}`}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{transaction.label}</p>
                  <p className="mt-1 text-xs text-zinc-600">
                    {transaction.kind} · {transaction.date}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-semibold tabular-nums">
                  {transaction.kind === "Expense" ? "-" : "+"}
                  {transaction.amount.toFixed(2)} {transaction.currency}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function Metric({
  currency,
  label,
  value,
}: {
  currency: string;
  label: string;
  value: number;
}) {
  return (
    <div>
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className="mt-1 font-semibold tabular-nums">
        {value.toFixed(2)} <span className="text-xs font-normal">{currency}</span>
      </dd>
    </div>
  );
}
