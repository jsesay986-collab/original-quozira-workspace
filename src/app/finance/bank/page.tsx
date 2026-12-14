import { io } from "next/cache";
import { notFound } from "next/navigation";
import { BankImportForm } from "@/app/finance/bank/import-form";
import {
  createBankAccount,
  createBankTransaction,
  setBankTransactionReconciled,
  updateBankAccount,
  updateBankTransaction,
} from "@/app/finance/bank/actions";
import { requireFinanceAccess, userHasFinanceAccess } from "@/lib/finance/access";
import { isBankAccountsEnabled } from "@/lib/finance/bank-availability";
import {
  bankAccountTypeLabels,
  bankTransactionCategoryLabels,
} from "@/lib/finance/bank";
import {
  getBankAccounts,
  getBankTransactions,
  getMatchableInvoices,
  type BankAccount,
  type BankTransaction,
} from "@/lib/finance/data";

type BankPageProps = PageProps<"/finance/bank">;

export default async function BankPage({ searchParams }: BankPageProps) {
  const params = await searchParams;
  if (!isBankAccountsEnabled()) notFound();

  const { profile, supabase } = await requireFinanceAccess("view");
  const canEdit = await userHasFinanceAccess(profile, "full");

  const [accounts, transactions] = await Promise.all([
    getBankAccounts(supabase),
    getBankTransactions(supabase),
  ]);
  const openInvoices = canEdit
    ? await getMatchableInvoices(supabase).catch(() => [])
    : [];

  const accountNames = new Map(accounts.map((a) => [a.id, a.name]));
  const unreconciledCount = transactions.filter((t) => !t.is_reconciled).length;

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Finance
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Bank accounts
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
          Track bank and cash accounts, record transactions, and mark items as
          reconciled once they match a statement. Reconciled transactions are
          locked until unreconciled.
        </p>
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

      {canEdit && accounts.length > 0 && (
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold">Record a transaction</h2>
          <p className="mt-1 text-sm text-zinc-600">
            Use a positive amount for money in and a negative amount for money
            out. {unreconciledCount} transaction
            {unreconciledCount === 1 ? "" : "s"} awaiting reconciliation.
          </p>
          <form
            action={createBankTransaction}
            className="mt-4 grid gap-4 md:grid-cols-3"
          >
            <label className="space-y-2 text-sm font-medium">
              Account
              <select
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2"
                name="bank_account_id"
                required
              >
                <option disabled value="">
                  Choose an account
                </option>
                {accounts
                  .filter((account) => account.is_active)
                  .map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name} ({account.currency})
                    </option>
                  ))}
              </select>
            </label>
            <label className="space-y-2 text-sm font-medium">
              Date
              <input
                className="w-full rounded-lg border border-zinc-300 px-3 py-2"
                name="transaction_date"
                required
                type="date"
                defaultValue={new Date().toISOString().slice(0, 10)}
              />
            </label>
            <label className="space-y-2 text-sm font-medium">
              Amount (+ in / − out)
              <input
                className="w-full rounded-lg border border-zinc-300 px-3 py-2"
                name="amount"
                required
                step="0.01"
                type="number"
              />
            </label>
            <label className="space-y-2 text-sm font-medium md:col-span-2">
              Description
              <input
                className="w-full rounded-lg border border-zinc-300 px-3 py-2"
                maxLength={300}
                name="description"
                required
              />
            </label>
            <label className="space-y-2 text-sm font-medium">
              Category
              <select
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2"
                defaultValue="other"
                name="category"
              >
                {Object.entries(bankTransactionCategoryLabels).map(
                  ([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  )
                )}
              </select>
            </label>
            <label className="space-y-2 text-sm font-medium">
              Reference
              <input
                className="w-full rounded-lg border border-zinc-300 px-3 py-2"
                maxLength={120}
                name="reference"
              />
            </label>
            <label className="space-y-2 text-sm font-medium">
              Match to open invoice (optional)
              <select
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2"
                defaultValue=""
                name="matched_invoice_id"
              >
                <option value="">No match</option>
                {openInvoices.map((invoice) => (
                  <option key={invoice.id} value={invoice.id}>
                    {invoice.invoice_number} — {invoice.balance_due.toFixed(2)}{" "}
                    {invoice.currency}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-2 text-sm font-medium md:col-span-3">
              Notes
              <input
                className="w-full rounded-lg border border-zinc-300 px-3 py-2"
                maxLength={4000}
                name="notes"
              />
            </label>
            <div className="md:col-span-3">
              <button className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-700">
                Save transaction
              </button>
            </div>
          </form>
        </section>
      )}

      {canEdit && accounts.some((account) => account.is_active) && (
        <BankImportForm accounts={accounts} />
      )}

      {canEdit && (
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold">Add a bank account</h2>
          <form action={createBankAccount} className="mt-4 grid gap-4 md:grid-cols-3">
            <AccountFields />
            <div className="md:col-span-3">
              <button className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-700">
                Create account
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {accounts.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600 sm:col-span-2 xl:col-span-3">
            No bank accounts yet.{canEdit ? " Add one above." : ""}
          </p>
        ) : (
          accounts.map((account) => (
            <BankAccountCard
              account={account}
              canEdit={canEdit}
              key={account.id}
            />
          ))
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Transactions</h2>
        {transactions.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600">
            No transactions recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Account</th>
                  <th className="px-4 py-3 font-medium">Description</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 text-right font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  {canEdit && <th className="px-4 py-3 font-medium">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {transactions.map((transaction) => (
                  <TransactionRow
                    accounts={accounts}
                    accountNames={accountNames}
                    canEdit={canEdit}
                    key={transaction.id}
                    transaction={transaction}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

async function BankAccountCard({
  account,
  canEdit,
}: {
  account: BankAccount;
  canEdit: boolean;
}) {
  await io();
  return (
    <article className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{account.name}</h3>
          <p className="mt-1 text-sm text-zinc-600">
            {bankAccountTypeLabels[account.account_type]}
            {account.bank_name ? ` · ${account.bank_name}` : ""}
            {!account.is_active && " · Inactive"}
          </p>
        </div>
        <p className="text-right">
          <span className="block text-xs text-zinc-500">Balance</span>
          <span className="font-semibold tabular-nums">
            {account.current_balance.toFixed(2)} {account.currency}
          </span>
        </p>
      </div>
      {canEdit && (
        <details className="mt-4 border-t border-zinc-100 pt-4">
          <summary className="cursor-pointer text-sm font-medium underline">
            Edit account
          </summary>
          <form action={updateBankAccount} className="mt-3 grid gap-3">
            <input name="id" type="hidden" value={account.id} />
            <AccountFields account={account} compact />
            <button className="min-h-10 rounded-lg border border-zinc-300 px-4 text-sm font-medium hover:bg-zinc-50">
              Save changes
            </button>
          </form>
        </details>
      )}
    </article>
  );
}

async function AccountFields({
  account,
  compact = false,
}: {
  account?: BankAccount;
  compact?: boolean;
}) {
  await io();
  return (
    <>
      <label className="space-y-2 text-sm font-medium">
        Account name
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2"
          defaultValue={account?.name ?? ""}
          maxLength={120}
          name="name"
          required
        />
      </label>
      <label className="space-y-2 text-sm font-medium">
        Bank name
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2"
          defaultValue={account?.bank_name ?? ""}
          maxLength={160}
          name="bank_name"
        />
      </label>
      <label className="space-y-2 text-sm font-medium">
        Account number
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2"
          defaultValue={account?.account_number ?? ""}
          maxLength={60}
          name="account_number"
        />
      </label>
      <label className="space-y-2 text-sm font-medium">
        Type
        <select
          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2"
          defaultValue={account?.account_type ?? "checking"}
          name="account_type"
        >
          {Object.entries(bankAccountTypeLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-2 text-sm font-medium">
        Currency
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2 uppercase"
          defaultValue={account?.currency ?? "USD"}
          maxLength={3}
          name="currency"
          pattern="[A-Za-z]{3}"
          required
        />
      </label>
      {!compact && (
        <label className="space-y-2 text-sm font-medium">
          Opening balance
          <input
            className="w-full rounded-lg border border-zinc-300 px-3 py-2"
            defaultValue={account ? account.opening_balance.toFixed(2) : "0.00"}
            name="opening_balance"
            required
            step="0.01"
            type="number"
          />
        </label>
      )}
      {!compact && (
        <label className="space-y-2 text-sm font-medium">
          Opening balance date
          <input
            className="w-full rounded-lg border border-zinc-300 px-3 py-2"
            defaultValue={account?.opening_balance_date ?? ""}
            name="opening_balance_date"
            type="date"
          />
        </label>
      )}
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          defaultChecked={account?.is_active ?? true}
          name="is_active"
          type="checkbox"
          value="on"
        />
        Active
      </label>
      <label className="space-y-2 text-sm font-medium md:col-span-2">
        Notes
        <textarea
          className="min-h-16 w-full rounded-lg border border-zinc-300 px-3 py-2"
          defaultValue={account?.notes ?? ""}
          maxLength={4000}
          name="notes"
          rows={2}
        />
      </label>
    </>
  );
}

function TransactionRow({
  accounts,
  accountNames,
  canEdit,
  transaction,
}: {
  accounts: BankAccount[];
  accountNames: Map<string, string>;
  canEdit: boolean;
  transaction: BankTransaction;
}) {
  const positive = transaction.amount > 0;
  return (
    <>
      <tr className="border-b border-zinc-100 align-top">
        <td className="px-4 py-3 whitespace-nowrap">{transaction.transaction_date}</td>
        <td className="px-4 py-3">{accountNames.get(transaction.bank_account_id) ?? "—"}</td>
        <td className="px-4 py-3">
          <p className="font-medium">{transaction.description}</p>
          {transaction.reference && (
            <p className="text-xs text-zinc-500">Ref: {transaction.reference}</p>
          )}
        </td>
        <td className="px-4 py-3">{bankTransactionCategoryLabels[transaction.category]}</td>
        <td
          className={`px-4 py-3 text-right font-semibold tabular-nums ${
            positive ? "text-emerald-700" : "text-red-700"
          }`}
        >
          {positive ? "+" : ""}
          {transaction.amount.toFixed(2)}
        </td>
        <td className="px-4 py-3">
          <span
            className={`inline-block rounded-full px-2.5 py-1 text-xs font-medium ${
              transaction.is_reconciled
                ? "bg-emerald-50 text-emerald-800"
                : "bg-amber-50 text-amber-800"
            }`}
          >
            {transaction.is_reconciled ? "Reconciled" : "Pending"}
          </span>
        </td>
        {canEdit && (
          <td className="px-4 py-3">
            <div className="flex flex-wrap gap-2">
              <form action={setBankTransactionReconciled}>
                <input name="id" type="hidden" value={transaction.id} />
                <input
                  name="reconciled"
                  type="hidden"
                  value={transaction.is_reconciled ? "" : "on"}
                />
                <button className="min-h-9 rounded-lg border border-zinc-300 px-3 text-xs font-medium hover:bg-zinc-50">
                  {transaction.is_reconciled ? "Unreconcile" : "Reconcile"}
                </button>
              </form>
              {!transaction.is_reconciled && (
                <details>
                  <summary className="cursor-pointer text-xs font-medium underline">
                    Edit
                  </summary>
                  <form
                    action={updateBankTransaction}
                    className="absolute z-10 mt-2 w-80 space-y-3 rounded-xl border border-zinc-200 bg-white p-4 shadow-lg"
                  >
                    <input name="id" type="hidden" value={transaction.id} />
                    <input
                      name="reference"
                      type="hidden"
                      value={transaction.reference ?? ""}
                    />
                    <input
                      name="matched_invoice_id"
                      type="hidden"
                      value={transaction.matched_invoice_id ?? ""}
                    />
                    <input
                      name="notes"
                      type="hidden"
                      value={transaction.notes ?? ""}
                    />
                    <label className="block space-y-1 text-xs font-medium">
                      Date
                      <input
                        className="w-full rounded-lg border border-zinc-300 px-2 py-1.5"
                        name="transaction_date"
                        required
                        type="date"
                        defaultValue={transaction.transaction_date}
                      />
                    </label>
                    <label className="block space-y-1 text-xs font-medium">
                      Description
                      <input
                        className="w-full rounded-lg border border-zinc-300 px-2 py-1.5"
                        maxLength={300}
                        name="description"
                        required
                        defaultValue={transaction.description}
                      />
                    </label>
                    <label className="block space-y-1 text-xs font-medium">
                      Amount
                      <input
                        className="w-full rounded-lg border border-zinc-300 px-2 py-1.5"
                        name="amount"
                        required
                        step="0.01"
                        type="number"
                        defaultValue={transaction.amount}
                      />
                    </label>
                    <label className="block space-y-1 text-xs font-medium">
                      Category
                      <select
                        className="w-full rounded-lg border border-zinc-300 bg-white px-2 py-1.5"
                        name="category"
                        defaultValue={transaction.category}
                      >
                        {Object.entries(bankTransactionCategoryLabels).map(
                          ([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          )
                        )}
                      </select>
                    </label>
                    <label className="block space-y-1 text-xs font-medium">
                      Account
                      <select
                        className="w-full rounded-lg border border-zinc-300 bg-white px-2 py-1.5"
                        name="bank_account_id"
                        required
                        defaultValue={transaction.bank_account_id}
                      >
                        {accounts.map((account) => (
                          <option key={account.id} value={account.id}>
                            {account.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button className="min-h-9 w-full rounded-lg bg-zinc-900 px-3 text-xs font-medium text-white hover:bg-zinc-700">
                      Save changes
                    </button>
                  </form>
                </details>
              )}
            </div>
          </td>
        )}
      </tr>
    </>
  );
}
