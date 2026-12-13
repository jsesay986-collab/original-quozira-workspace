import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
import {
  createExpense,
  restoreExpense,
  softDeleteExpense,
  updateExpense,
  voidExpense,
} from "@/app/finance/actions";
import { requireFinanceAccess, userHasFinanceAccess } from "@/lib/finance/access";
import { isFinanceSoftDeleteEnabled } from "@/lib/finance/availability";
import {
  getExpenseCategories,
  getExpenses,
  getFinanceClients,
  getReceipts,
  type Expense,
  type ExpenseCategory,
} from "@/lib/finance/data";
import { Card, PageHeader } from "@/components/ui";

type ExpensesPageProps = PageProps<"/finance/expenses">;

export default function ExpensesPage(props: ExpensesPageProps) {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-zinc-600">Checking finance access...</p>
      }
    >
      <ExpensesPageContent {...props} />
    </Suspense>
  );
}

async function ExpensesPageContent({
  searchParams,
}: ExpensesPageProps) {
  await io();
  const params = await searchParams;
  const { profile, supabase } = await requireFinanceAccess("view");
  const softDeleteEnabled = isFinanceSoftDeleteEnabled();
  const [expensesResult, categoryResult, clientResult, receiptResult, canEdit] =
    await Promise.all([
      getExpenses(supabase).then(
        (data) => ({ data, error: null }),
        (error: unknown) => ({ data: null, error })
      ),
      getExpenseCategories(supabase).then(
        (data) => ({ data, error: null }),
        (error: unknown) => ({ data: null, error })
      ),
      getFinanceClients(supabase).then(
        (data) => ({ data, error: null }),
        (error: unknown) => ({ data: null, error })
      ),
      getReceipts(supabase).then(
        (data) => ({ data, error: null }),
        (error: unknown) => ({ data: null, error })
      ),
      userHasFinanceAccess(profile, "full"),
    ]);

  if (
    expensesResult.error ||
    categoryResult.error ||
    clientResult.error ||
    receiptResult.error
  ) {
    return (
      <div className="space-y-7">
        <PageHeader eyebrow="Finance" title="Company expenses" />
        <Card className="border-amber-200 bg-amber-50 p-5">
          <h2 className="font-semibold text-amber-950">
            Expense data unavailable
          </h2>
          <p className="mt-2 text-sm leading-6 text-amber-900">
            One or more hosted finance tables or permissions could not be read.
            No expense or receipt was changed.
          </p>
        </Card>
      </div>
    );
  }

  const expenses = expensesResult.data ?? [];
  const categories = categoryResult.data ?? [];
  const clients = clientResult.data ?? [];
  const receipts = receiptResult.data ?? [];
  const categoryNames = new Map(
    categories.map((category) => [category.id, category.name])
  );
  const includeHistory =
    params.include_voided_deleted === "on";
  const visibleExpenses = expenses.filter((expense) => {
    if (includeHistory) return true;
    return expense.status === "active" &&
      (!softDeleteEnabled || expense.deleted_at === null);
  });
  const isSuperAdmin = profile.role === "super_admin";
  const clientNames = new Map(
    clients.map((client) => [client.client_id, client.company_name])
  );
  const receiptsByExpense = new Map<string, typeof receipts>();

  for (const receipt of receipts) {
    const current = receiptsByExpense.get(receipt.expense_id) ?? [];
    current.push(receipt);
    receiptsByExpense.set(receipt.expense_id, current);
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Finance
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Company expenses</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
          Record expenses and keep receipt files in the private finance bucket.
          Voids remain in history and are excluded from totals.
        </p>
        </div>
        <Link
          className="inline-flex min-h-11 items-center rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
          href="/finance/categories"
        >
          Manage categories
        </Link>
      </header>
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

      {canEdit && (
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Record an expense</h2>
            {categories.filter((category) => category.is_active).length === 0 && (
              <Link
                className="text-sm font-medium text-zinc-800 underline underline-offset-4"
                href="/finance/categories"
              >
                Add expense categories
              </Link>
            )}
          </div>
          <form action={createExpense} className="mt-4 grid gap-4 md:grid-cols-2">
            <ExpenseFields categories={categories} clients={clients} />
            <div className="md:col-span-2">
              <button className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-700">
                Save expense
              </button>
            </div>
          </form>
        </section>
      )}
      {canEdit && isSuperAdmin && !softDeleteEnabled && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          Expense deletion is unavailable because the soft-delete migration is not enabled in this environment.
          No expense is hard-deleted. Apply and verify the migration before enabling it.
        </p>
      )}

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Expense history</h2>
          <form action="/finance/expenses" method="get">
            <label className="flex items-center gap-2 text-sm">
              <input
                defaultChecked={includeHistory}
                name="include_voided_deleted"
                type="checkbox"
                value="on"
              />
              {softDeleteEnabled ? "Include voided/deleted" : "Include voided"}
            </label>
          </form>
        </div>
        {visibleExpenses.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600">
            No expense records yet.
          </p>
        ) : (
          <div className="space-y-3">
            {visibleExpenses.map((expense) => {
              const expenseReceipts = receiptsByExpense.get(expense.id) ?? [];
              const hasCurrentReceipt = expenseReceipts.some(
                (receipt) => receipt.is_current
              );
              const hasPendingReceipt = expenseReceipts.some(
                (receipt) => receipt.upload_status === "pending"
              );

              return (
                <article
                  className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm"
                  key={expense.id}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="font-semibold">{expense.payee}</p>
                      <p className="mt-1 text-sm text-zinc-600">
                        {expense.expense_date} · {categoryNames.get(expense.category_id) ?? "Unlisted category"}
                        {expense.client_id
                          ? ` · ${clientNames.get(expense.client_id) ?? "Client unavailable"}`
                          : ""}
                      </p>
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="font-semibold tabular-nums">
                        {expense.amount.toFixed(2)} {expense.currency}
                      </p>
                      <span className="mt-1 inline-block rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700">
                        {expense.status}
                      </span>
                    </div>
                  </div>
                  {expense.status === "void" && (
                    <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
                      Voided: {expense.void_reason}
                    </p>
                  )}
                  {softDeleteEnabled && expense.deleted_at !== null && (
                    <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-950">
                      Deleted: {expense.deletion_reason}
                    </p>
                  )}
                  {softDeleteEnabled && isSuperAdmin && expense.deleted_at !== null && (
                    <form action={restoreExpense} className="mt-4 border-t border-zinc-100 pt-4">
                      <input name="id" type="hidden" value={expense.id} />
                      <button
                        className="min-h-10 rounded-lg border border-zinc-300 px-4 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
                        type="submit"
                      >
                        Restore expense
                      </button>
                    </form>
                  )}
                  {softDeleteEnabled && isSuperAdmin && expense.deleted_at === null && (
                    <details className="mt-4 border-t border-zinc-100 pt-4">
                      <summary className="cursor-pointer text-sm font-medium text-red-800 underline">
                        Delete expense
                      </summary>
                      <form action={softDeleteExpense} className="mt-3 flex flex-wrap items-end gap-3">
                        <input name="id" type="hidden" value={expense.id} />
                        <label className="min-w-64 flex-1 space-y-2 text-sm font-medium">
                          Required deletion reason
                          <input
                            className="w-full rounded-lg border border-zinc-300 px-3 py-2"
                            maxLength={2000}
                            name="reason"
                            required
                          />
                        </label>
                        <button
                          className="min-h-10 rounded-lg bg-red-800 px-4 text-sm font-medium text-white hover:bg-red-700"
                          type="submit"
                        >
                          Soft delete expense
                        </button>
                      </form>
                    </details>
                  )}
                  {softDeleteEnabled && isSuperAdmin && expense.deleted_at === null && expense.status === "void" && (
                    <form action={restoreExpense} className="mt-3">
                      <input name="id" type="hidden" value={expense.id} />
                      <button
                        className="min-h-10 rounded-lg border border-zinc-300 px-4 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
                        type="submit"
                      >
                        Restore voided expense
                      </button>
                    </form>
                  )}

                  {expenseReceipts.length > 0 && (
                    <ul className="mt-4 space-y-2 border-t border-zinc-100 pt-4">
                      {expenseReceipts.map((receipt) => (
                        <li
                          className="flex flex-wrap items-center justify-between gap-2 text-sm"
                          key={receipt.id}
                        >
                          <span>
                            Receipt: {receipt.original_filename} · {receipt.upload_status}
                            {receipt.is_current ? " · current" : ""}
                          </span>
                          {receipt.upload_status === "ready" &&
                            (!softDeleteEnabled ||
                              expense.deleted_at === null ||
                              isSuperAdmin) && (
                            <a
                              className="font-medium underline"
                              href={`/finance/receipts/${receipt.id}/download`}
                            >
                              Download securely
                            </a>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}

                  {canEdit &&
                    expense.status === "active" &&
                    (!softDeleteEnabled || expense.deleted_at === null) && (
                    <div className="mt-4 flex flex-wrap gap-4 border-t border-zinc-100 pt-4">
                      <details>
                        <summary className="cursor-pointer text-sm font-medium underline">
                          Edit expense
                        </summary>
                        <form action={updateExpense} className="mt-4 grid gap-4 md:grid-cols-2">
                          <input name="id" type="hidden" value={expense.id} />
                          <ExpenseFields
                            categories={categories}
                            clients={clients}
                            expense={expense}
                          />
                          <div className="md:col-span-2">
                            <button className="min-h-10 rounded-lg border border-zinc-300 px-4 text-sm font-medium hover:bg-zinc-50">
                              Save changes
                            </button>
                          </div>
                        </form>
                      </details>
                      <details>
                        <summary className="cursor-pointer text-sm font-medium text-red-800 underline">
                          Void expense
                        </summary>
                        <form action={voidExpense} className="mt-3 flex flex-wrap items-end gap-3">
                          <input name="id" type="hidden" value={expense.id} />
                          <label className="min-w-64 flex-1 space-y-2 text-sm font-medium">
                            Reason
                            <input
                              className="w-full rounded-lg border border-zinc-300 px-3 py-2"
                              maxLength={2000}
                              name="reason"
                              required
                            />
                          </label>
                          <button className="min-h-10 rounded-lg bg-red-800 px-4 text-sm font-medium text-white hover:bg-red-700">
                            Void and retain history
                          </button>
                        </form>
                      </details>
                    </div>
                  )}

                  {canEdit &&
                    !hasCurrentReceipt &&
                    expense.status === "active" &&
                    (!softDeleteEnabled || expense.deleted_at === null) && (
                    <div className="mt-4 border-t border-zinc-100 pt-4">
                      {hasPendingReceipt ? (
                        <p className="text-sm text-amber-900">
                          A receipt upload is still pending. Do not retry until its status is reviewed.
                        </p>
                      ) : (
                        <form
                          action="/finance/receipts/upload"
                          className="flex flex-wrap items-end gap-3"
                          encType="multipart/form-data"
                          method="post"
                        >
                          <input name="expenseId" type="hidden" value={expense.id} />
                          <label className="space-y-2 text-sm font-medium">
                            Add receipt (PDF, JPEG or PNG; max 5 MB)
                            <input
                              accept="application/pdf,image/jpeg,image/png"
                              className="block max-w-full text-sm"
                              name="receipt"
                              required
                              type="file"
                            />
                          </label>
                          <button className="min-h-10 rounded-lg border border-zinc-300 px-4 text-sm font-medium hover:bg-zinc-50">
                            Upload receipt
                          </button>
                        </form>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function ExpenseFields({
  categories,
  clients,
  expense,
}: {
  categories: ExpenseCategory[];
  clients: Array<{ client_id: string; company_name: string }>;
  expense?: Expense;
}) {
  const activeCategories = categories.filter(
    (category) => category.is_active || category.id === expense?.category_id
  );

  return (
    <>
      <label className="space-y-2 text-sm font-medium">
        Expense date
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2"
          defaultValue={
            expense?.expense_date ?? new Date().toISOString().slice(0, 10)
          }
          name="expense_date"
          required
          type="date"
        />
      </label>
      <label className="space-y-2 text-sm font-medium">
        Amount
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2"
          defaultValue={expense?.amount.toFixed(2) ?? ""}
          max="9999999999.99"
          min="0.01"
          name="amount"
          required
          step="0.01"
          type="number"
        />
      </label>
      <label className="space-y-2 text-sm font-medium">
        Currency
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2 uppercase"
          defaultValue={expense?.currency ?? "USD"}
          maxLength={3}
          name="currency"
          pattern="[A-Za-z]{3}"
          required
        />
      </label>
      <label className="space-y-2 text-sm font-medium">
        Category
        <select
          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2"
          defaultValue={expense?.category_id ?? ""}
          name="category_id"
          required
        >
          <option disabled value="">Choose a category</option>
          {activeCategories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}{category.is_active ? "" : " (inactive)"}
            </option>
          ))}
        </select>
        {activeCategories.length === 0 && (
          <span className="block text-xs font-normal text-amber-800">
            No active categories yet.{" "}
            <Link className="underline underline-offset-2" href="/finance/categories">
              Create or manage categories
            </Link>
            .
          </span>
        )}
      </label>
      <label className="space-y-2 text-sm font-medium">
        Payee
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2"
          defaultValue={expense?.payee ?? ""}
          maxLength={200}
          name="payee"
          required
        />
      </label>
      <label className="space-y-2 text-sm font-medium">
        Who paid
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2"
          defaultValue={expense?.paid_by ?? ""}
          maxLength={200}
          name="paid_by"
          required
        />
      </label>
      <label className="space-y-2 text-sm font-medium">
        Client (optional)
        <select
          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2"
          defaultValue={expense?.client_id ?? ""}
          name="client_id"
        >
          <option value="">Company expense</option>
          {clients.map((client) => (
            <option key={client.client_id} value={client.client_id}>
              {client.company_name}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-2 text-sm font-medium md:col-span-2">
        Note
        <textarea
          className="min-h-20 w-full rounded-lg border border-zinc-300 px-3 py-2"
          defaultValue={expense?.note ?? ""}
          maxLength={5000}
          name="note"
          rows={2}
        />
      </label>
    </>
  );
}
