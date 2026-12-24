import Link from "next/link";
import { notFound } from "next/navigation";
import { requireFinanceAccess } from "@/lib/finance/access";
import { getExpenseCategories, getFinanceClients, getReceipts } from "@/lib/finance/data";

type ExpenseDetailsPageProps = {
  params: Promise<{ expenseId: string }>;
};

export default async function ExpenseDetailsPage({ params }: ExpenseDetailsPageProps) {
  const { expenseId } = await params;
  const { supabase } = await requireFinanceAccess("view");
  const { data: expense, error } = await supabase
    .from("expenses")
    .select("*")
    .eq("id", expenseId)
    .maybeSingle();
  if (error) throw error;
  if (!expense) notFound();

  const [categories, clients, receipts] = await Promise.all([
    getExpenseCategories(supabase),
    getFinanceClients(supabase),
    getReceipts(supabase),
  ]);
  const category = categories.find((item) => item.id === expense.category_id);
  const client = clients.find((item) => item.client_id === expense.client_id);
  const expenseReceipts = receipts.filter((receipt) => receipt.expense_id === expense.id);

  return (
    <div className="space-y-6">
      <Link
        className="inline-flex min-h-10 items-center text-sm font-medium text-zinc-700 underline underline-offset-4"
        href="/finance/expenses"
      >
        Back to expenses
      </Link>

      <section className="rounded-xl border border-zinc-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
              Expense details
            </p>
            <h1 className="mt-2 text-2xl font-semibold text-zinc-950">{expense.payee}</h1>
          </div>
          <a
            className="min-h-10 rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
            download
            href={`/api/finance/expenses/${expense.id}/pdf`}
          >
            Download expense PDF
          </a>
        </div>

        <dl className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Detail label="Expense date" value={expense.expense_date} />
          <Detail label="Category" value={category?.name ?? "Unlisted category"} />
          <Detail label="Amount" value={`${expense.amount.toFixed(2)} ${expense.currency}`} />
          <Detail label="Status" value={expense.status} />
          <Detail label="Client" value={expense.client_id ? (client?.company_name ?? "Client unavailable") : "None"} />
          <Detail label="Reference" value={expense.note ?? "None"} />
          <Detail label="Created" value={new Date(expense.created_at).toLocaleString()} />
          <Detail label="Last updated" value={new Date(expense.updated_at).toLocaleString()} />
        </dl>

        <div className="mt-6 border-t border-zinc-100 pt-5">
          <h2 className="text-sm font-semibold text-zinc-900">Description</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-zinc-700">
            {expense.note || "No description recorded."}
          </p>
        </div>

        {expense.status === "void" && (
          <div className="mt-5 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
            Voided: {expense.void_reason || "No reason recorded."}
          </div>
        )}
        {expense.deleted_at && (
          <div className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-950">
            Deleted: {expense.deletion_reason || "No reason recorded."}
          </div>
        )}
      </section>

      {expenseReceipts.length > 0 && (
        <section className="rounded-xl border border-zinc-200 bg-white p-5">
          <h2 className="text-lg font-semibold">Receipts</h2>
          <ul className="mt-3 space-y-2">
            {expenseReceipts.map((receipt) => (
              <li className="flex flex-wrap items-center justify-between gap-2 text-sm" key={receipt.id}>
                <span>
                  {receipt.original_filename} · {receipt.upload_status}
                  {receipt.is_current ? " · current" : ""}
                </span>
                {receipt.upload_status === "ready" && (
                  <a className="font-medium underline" href={`/finance/receipts/${receipt.id}/download`}>
                    Download securely
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase text-zinc-500">{label}</dt>
      <dd className="mt-1 text-sm text-zinc-900">{value}</dd>
    </div>
  );
}
