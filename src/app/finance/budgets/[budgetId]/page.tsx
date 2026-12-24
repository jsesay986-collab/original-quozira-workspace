import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { updateBudgetDetails, updateBudgetStatus } from "@/app/finance/budgets/actions";
import { requireFinanceAccess, userHasFinanceAccess } from "@/lib/finance/access";
import { budgetPeriodLabel } from "@/lib/finance/budgets";

type BudgetDetailsPageProps = PageProps<"/finance/budgets/[budgetId]">;

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-500 focus:outline-none";
const labelClass = "mb-1 block text-xs font-medium text-zinc-600";
const buttonClass =
  "min-h-10 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700";

const budgetStatusLabels: Record<string, string> = {
  draft: "Draft",
  approved: "Approved",
  closed: "Closed",
};

export default async function BudgetDetailsPage({
  params,
  searchParams,
}: BudgetDetailsPageProps) {
  await io();
  const [{ budgetId }, query] = await Promise.all([params, searchParams]);
  const { profile, supabase } = await requireFinanceAccess("view");
  const canWrite = await userHasFinanceAccess(profile, "full");
  const { data: budget, error } = await supabase
    .from("finance_budgets")
    .select("*")
    .eq("id", budgetId)
    .maybeSingle();

  if (error) throw error;
  if (!budget) notFound();

  const categoryName = budget.expense_category_id
    ? await supabase
        .from("expense_categories")
        .select("name")
        .eq("id", budget.expense_category_id)
        .maybeSingle()
    : null;

  if (categoryName?.error) throw categoryName.error;

  return (
    <div className="space-y-6">
      <Link
        className="inline-flex min-h-10 items-center text-sm font-medium text-zinc-700 underline underline-offset-4"
        href="/finance/budgets"
      >
        Back to budgets
      </Link>

      {query.message && (
        <p
          className={
            query.kind === "error"
              ? "rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
              : "rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
          }
          role={query.kind === "error" ? "alert" : "status"}
        >
          {query.message}
        </p>
      )}

      <section className="rounded-xl border border-zinc-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
              Budget details
            </p>
            <h1 className="mt-2 text-2xl font-semibold text-zinc-950">
              {budget.name}
            </h1>
          </div>
          <span className="rounded-full bg-zinc-100 px-3 py-1 text-sm font-medium text-zinc-700">
            {budgetStatusLabels[budget.status]}
          </span>
          <a
            className="min-h-10 rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
            href={`/api/finance/budgets/${budget.id}/pdf`}
            download
          >
            Download budget PDF
          </a>
        </div>

        <dl className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-xs font-medium uppercase text-zinc-500">Period</dt>
            <dd className="mt-1 text-sm text-zinc-900">{budgetPeriodLabel(budget)}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-zinc-500">Expense category</dt>
            <dd className="mt-1 text-sm text-zinc-900">
              {budget.expense_category_id
                ? categoryName?.data?.name ?? "Category unavailable"
                : "All expenses"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-zinc-500">Budget amount</dt>
            <dd className="mt-1 text-sm text-zinc-900">
              {budget.amount.toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}{" "}
              {budget.currency}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-zinc-500">Created</dt>
            <dd className="mt-1 text-sm text-zinc-900">
              {new Date(budget.created_at).toLocaleString()}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-zinc-500">Last updated</dt>
            <dd className="mt-1 text-sm text-zinc-900">
              {new Date(budget.updated_at).toLocaleString()}
            </dd>
          </div>
          {budget.approved_at && (
            <div>
              <dt className="text-xs font-medium uppercase text-zinc-500">Last approved</dt>
              <dd className="mt-1 text-sm text-zinc-900">
                {new Date(budget.approved_at).toLocaleString()}
              </dd>
            </div>
          )}
        </dl>

        <div className="mt-6 border-t border-zinc-100 pt-5">
          <h2 className="text-sm font-semibold text-zinc-900">Notes</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-zinc-700">
            {budget.notes || "No notes recorded."}
          </p>
        </div>
      </section>

      {canWrite && (
        <section className="rounded-xl border border-zinc-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-zinc-950">Edit budget</h2>
          <p className="mt-1 text-sm text-zinc-600">
            Name, notes, and amount may be updated for draft, approved, and closed budgets.
            Period, category, and currency remain fixed.
          </p>
          <form action={updateBudgetDetails} className="mt-4 space-y-4">
            <input name="id" type="hidden" value={budget.id} />
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="budget-edit-name">Name</label>
                <input
                  className={inputClass}
                  defaultValue={budget.name}
                  id="budget-edit-name"
                  maxLength={200}
                  name="name"
                  required
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="budget-edit-amount">Budget amount</label>
                <input
                  className={inputClass}
                  defaultValue={budget.amount.toFixed(2)}
                  id="budget-edit-amount"
                  inputMode="decimal"
                  min="0.01"
                  name="amount"
                  required
                  step="0.01"
                  type="number"
                />
              </div>
            </div>
            <div>
              <label className={labelClass} htmlFor="budget-edit-notes">Notes</label>
              <textarea
                className={inputClass}
                defaultValue={budget.notes ?? ""}
                id="budget-edit-notes"
                maxLength={4000}
                name="notes"
                rows={4}
              />
            </div>
            <button className={buttonClass} type="submit">Save budget details</button>
          </form>

          <div className="mt-6 flex flex-wrap gap-3 border-t border-zinc-100 pt-5">
            {budget.status === "draft" && (
              <form action={updateBudgetStatus}>
                <input name="id" type="hidden" value={budget.id} />
                <input name="status" type="hidden" value="approved" />
                <button className={buttonClass} type="submit">Approve budget</button>
              </form>
            )}
            {budget.status === "approved" && (
              <form action={updateBudgetStatus}>
                <input name="id" type="hidden" value={budget.id} />
                <input name="status" type="hidden" value="closed" />
                <button className={buttonClass} type="submit">Close budget</button>
              </form>
            )}
            {budget.status === "closed" && (
              <form action={updateBudgetStatus}>
                <input name="id" type="hidden" value={budget.id} />
                <input name="status" type="hidden" value="approved" />
                <button className={buttonClass} type="submit">Reopen budget</button>
              </form>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
