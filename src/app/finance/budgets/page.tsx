import Link from "next/link";
import { io } from "next/cache";
import { createBudget, updateBudgetStatus } from "@/app/finance/budgets/actions";
import { requireFinanceAccess, userHasFinanceAccess } from "@/lib/finance/access";
import { isFinanceSoftDeleteEnabled } from "@/lib/finance/availability";
import { budgetPeriodLabel } from "@/lib/finance/budgets";
import { Card, EmptyState, PageHeader } from "@/components/ui";

type BudgetsPageProps = PageProps<"/finance/budgets">;

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:border-zinc-500 focus:outline-none";
const labelClass = "mb-1 block text-xs font-medium text-zinc-600";
const buttonClass =
  "rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50";
const smallButtonClass =
  "rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50";

const budgetStatusLabels: Record<string, string> = {
  draft: "Draft",
  approved: "Approved",
  closed: "Closed",
};

export default async function BudgetsPage({ searchParams }: BudgetsPageProps) {
  await io();
  const params = await searchParams;
  const { profile, supabase } = await requireFinanceAccess("view");
  const canWrite = await userHasFinanceAccess(profile, "full");
  const softDelete = isFinanceSoftDeleteEnabled();

  const [budgetsResult, categoriesResult, expensesResult] = await Promise.all([
    supabase
      .from("finance_budgets")
      .select("*")
      .order("budget_year", { ascending: false })
      .order("budget_month", { ascending: true, nullsFirst: false })
      .limit(500),
    supabase
      .from("expense_categories")
      .select("id, name")
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("expenses")
      .select("expense_date, amount, currency, category_id, status, deleted_at")
      .limit(10000),
  ]);

  if (budgetsResult.error) throw budgetsResult.error;
  if (categoriesResult.error) throw categoriesResult.error;
  if (expensesResult.error) throw expensesResult.error;

  const budgets = budgetsResult.data;
  const categories = categoriesResult.data;
  const expenses = expensesResult.data;

  const categoryNames = new Map(categories.map((c) => [c.id, c.name]));

  const actualFor = (budget: (typeof budgets)[number]) => {
    const prefix = `${budget.budget_year}-${String(budget.budget_month ?? 0).padStart(2, "0")}`;
    let total = 0;
    for (const expense of expenses) {
      if (expense.status !== "active") continue;
      if (softDelete && expense.deleted_at !== null) continue;
      if (expense.currency !== budget.currency) continue;
      if (budget.expense_category_id && expense.category_id !== budget.expense_category_id)
        continue;
      if (budget.budget_month === null) {
        if (!expense.expense_date.startsWith(`${budget.budget_year}-`)) continue;
      } else if (!expense.expense_date.startsWith(prefix)) {
        continue;
      }
      total += expense.amount;
    }
    return total;
  };

  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear, currentYear + 1, currentYear - 1];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Finance"
        title="Budgets"
        description="Approved budgets are compared against actual recorded expenses. Amounts stay separated by currency."
      />

      {params.message && (
        <p
          className={
            params.kind === "error"
              ? "rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
              : "rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
          }
          role={params.kind === "error" ? "alert" : "status"}
        >
          {params.message}
        </p>
      )}

      {canWrite && (
        <form
          action={createBudget}
          className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5"
        >
          <h2 className="text-base font-semibold">New budget</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className={labelClass} htmlFor="bd-name">
                Name
              </label>
              <input
                id="bd-name"
                name="name"
                required
                maxLength={200}
                className={inputClass}
                placeholder="e.g. Marketing spend 2026"
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="bd-year">
                Year
              </label>
              <select id="bd-year" name="budget_year" className={inputClass}>
                {yearOptions.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="bd-month">
                Month (blank = annual)
              </label>
              <select id="bd-month" name="budget_month" className={inputClass} defaultValue="">
                <option value="">Annual</option>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    {new Date(Date.UTC(2026, m - 1, 1)).toLocaleString("en", {
                      month: "long",
                      timeZone: "UTC",
                    })}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="bd-category">
                Expense category (blank = all)
              </label>
              <select
                id="bd-category"
                name="expense_category_id"
                className={inputClass}
                defaultValue=""
              >
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="bd-amount">
                Budget amount
              </label>
              <input
                id="bd-amount"
                name="amount"
                required
                inputMode="decimal"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="bd-currency">
                Currency
              </label>
              <input
                id="bd-currency"
                name="currency"
                required
                maxLength={3}
                defaultValue="USD"
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label className={labelClass} htmlFor="bd-notes">
              Notes
            </label>
            <textarea
              id="bd-notes"
              name="notes"
              rows={2}
              maxLength={4000}
              className={inputClass}
            />
          </div>
          <button type="submit" className={buttonClass}>
            Create draft budget
          </button>
        </form>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Budgets</h2>
        {budgets.length === 0 ? (
          <EmptyState
            title="No budgets yet"
            description="Create a draft budget, then approve it to start tracking actual spending."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
            <table className="min-w-full divide-y divide-zinc-200 text-sm">
              <thead className="bg-zinc-50 text-left text-xs font-medium uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="px-4 py-3">Budget</th>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Scope</th>
                  <th className="px-4 py-3 text-right">Planned</th>
                  <th className="px-4 py-3 text-right">Actual</th>
                  <th className="px-4 py-3 text-right">Remaining</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {budgets.map((budget) => {
                  const actual = actualFor(budget);
                  const remaining = budget.amount - actual;
                  const over = actual > budget.amount;
                  return (
                    <tr key={budget.id}>
                      <td className="px-4 py-3 font-medium text-zinc-900">
                        <Link
                          className="underline underline-offset-4 hover:text-zinc-600"
                          href={`/finance/budgets/${budget.id}`}
                        >
                          {budget.name}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-zinc-700">
                        {budgetPeriodLabel(budget)}
                      </td>
                      <td className="px-4 py-3 text-zinc-700">
                        {budget.expense_category_id
                          ? (categoryNames.get(budget.expense_category_id) ??
                            "Category")
                          : "All expenses"}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {budget.amount.toLocaleString()} {budget.currency}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {actual.toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}{" "}
                        {budget.currency}
                      </td>
                      <td
                        className={`px-4 py-3 text-right tabular-nums ${
                          over ? "font-medium text-red-700" : "text-zinc-700"
                        }`}
                      >
                        {remaining.toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}{" "}
                        {budget.currency}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700">
                          {budgetStatusLabels[budget.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap justify-end gap-1">
                          <a
                            className={smallButtonClass}
                            href={`/api/finance/budgets/${budget.id}/pdf`}
                            download
                          >
                            Download PDF
                          </a>
                          {canWrite && budget.status === "draft" && (
                            <form action={updateBudgetStatus} className="flex gap-1">
                              <input type="hidden" name="id" value={budget.id} />
                              <input type="hidden" name="status" value="approved" />
                              <button type="submit" className={smallButtonClass}>
                                Approve
                              </button>
                            </form>
                          )}
                          {canWrite && budget.status === "approved" && (
                            <form action={updateBudgetStatus}>
                              <input type="hidden" name="id" value={budget.id} />
                              <input type="hidden" name="status" value="closed" />
                              <button type="submit" className={smallButtonClass}>
                                Close
                              </button>
                            </form>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Card className="p-5">
        <p className="text-sm text-zinc-600">
          Budgets compare planned amounts against expenses recorded in this
          workspace. Draft budgets do not constrain spending — they are planning
          records. Approval locks the period, category, currency and amount.
        </p>
      </Card>
    </div>
  );
}

