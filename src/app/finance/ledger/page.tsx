import { io } from "next/cache";
import { notFound } from "next/navigation";
import {
  addJournalLine,
  createLedgerAccount,
  deleteJournalEntry,
  deleteJournalLine,
  setJournalEntryStatus,
  updateLedgerAccount,
} from "@/app/finance/ledger/actions";
import { JournalEntryForm } from "@/app/finance/ledger/journal-form";
import { requireFinanceAccess, userHasFinanceAccess } from "@/lib/finance/access";
import { isLedgerEnabled } from "@/lib/finance/ledger-availability";
import {
  journalEntryStatusLabels,
  ledgerAccountTypeLabels,
} from "@/lib/finance/ledger";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type LedgerPageProps = PageProps<"/finance/ledger">;

export default async function LedgerPage({ searchParams }: LedgerPageProps) {
  const params = await searchParams;
  if (!isLedgerEnabled()) notFound();

  const { profile, supabase } = await requireFinanceAccess("view");
  const canEdit = await userHasFinanceAccess(profile, "full");

  const asOf = typeof params.as_of === "string" && params.as_of
    ? params.as_of
    : new Date().toISOString().slice(0, 10);

  const [accountsResult, entriesResult, trialResult] = await Promise.all([
    supabase.from("ledger_accounts").select("*").order("code"),
    supabase
      .from("journal_entries")
      .select("*")
      .order("entry_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.rpc("ledger_trial_balance", { target_date: asOf }),
  ]);

  if (accountsResult.error) throw accountsResult.error;
  if (entriesResult.error) throw entriesResult.error;
  if (trialResult.error) throw trialResult.error;

  const accounts = accountsResult.data;
  const entries = entriesResult.data;
  const trial = trialResult.data ?? [];

  const entryIds = entries.map((entry) => entry.id);
  const linesByEntry = new Map<
    string,
    {
      id: string;
      ledger_account_id: string;
      debit: number;
      credit: number;
      memo: string | null;
    }[]
  >();

  if (entryIds.length > 0) {
    const { data: lines, error } = await supabase
      .from("journal_lines")
      .select("id, journal_entry_id, ledger_account_id, debit, credit, memo")
      .in("journal_entry_id", entryIds);
    if (error) throw error;
    for (const line of lines ?? []) {
      const list = linesByEntry.get(line.journal_entry_id) ?? [];
      list.push(line);
      linesByEntry.set(line.journal_entry_id, list);
    }
  }

  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const accountOptions = accounts
    .filter((a) => a.is_active)
    .map((a) => ({ id: a.id, code: a.code, name: a.name }));

  const trialTotals = trial.reduce(
    (acc, row) => ({
      debit: acc.debit + Number(row.debit_total),
      credit: acc.credit + Number(row.credit_total),
    }),
    { debit: 0, credit: 0 }
  );

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Finance
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          General ledger
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
          Double-entry bookkeeping: every journal entry must balance before it
          can be posted. Posted entries are immutable — void them and re-enter
          corrections.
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

      {canEdit && (
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold">New journal entry</h2>
          <JournalEntryForm accounts={accountOptions} />
        </section>
      )}

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Journal entries</h2>
        {entries.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600">
            No journal entries yet.
          </p>
        ) : (
          <div className="space-y-3">
            {entries.map((entry) => (
              <EntryCard
                accountById={accountById}
                canEdit={canEdit}
                entry={entry}
                key={entry.id}
                lines={linesByEntry.get(entry.id) ?? []}
              />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-lg font-semibold">Trial balance</h2>
          <form className="flex items-center gap-2 text-sm" method="get">
            <label className="text-zinc-600">As of</label>
            <input
              className="rounded-lg border border-zinc-300 px-3 py-1.5"
              defaultValue={asOf}
              name="as_of"
              type="date"
            />
            <button className="min-h-9 rounded-lg border border-zinc-300 px-3 font-medium hover:bg-zinc-50">
              Update
            </button>
          </form>
        </div>
        <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
                <th className="px-4 py-3 font-medium">Code</th>
                <th className="px-4 py-3 font-medium">Account</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 text-right font-medium">Debits</th>
                <th className="px-4 py-3 text-right font-medium">Credits</th>
                <th className="px-4 py-3 text-right font-medium">Balance</th>
              </tr>
            </thead>
            <tbody>
              {trial.map((row) => (
                <tr className="border-b border-zinc-100" key={row.ledger_account_id}>
                  <td className="px-4 py-3 font-mono text-xs">{row.account_code}</td>
                  <td className="px-4 py-3 font-medium">{row.account_name}</td>
                  <td className="px-4 py-3">{ledgerAccountTypeLabels[row.account_type] ?? row.account_type}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {Number(row.debit_total) > 0 ? Number(row.debit_total).toFixed(2) : "—"}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {Number(row.credit_total) > 0 ? Number(row.credit_total).toFixed(2) : "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">
                    {Number(row.balance).toFixed(2)}
                  </td>
                </tr>
              ))}
              <tr className="bg-zinc-50 font-semibold">
                <td className="px-4 py-3" colSpan={3}>
                  Totals
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {trialTotals.debit.toFixed(2)}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {trialTotals.credit.toFixed(2)}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {(trialTotals.debit - trialTotals.credit).toFixed(2)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Chart of accounts</h2>
        {canEdit && (
          <details className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
            <summary className="cursor-pointer text-sm font-medium underline">
              Add a ledger account
            </summary>
            <AccountForm />
          </details>
        )}
        <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
                <th className="px-4 py-3 font-medium">Code</th>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Active</th>
                {canEdit && <th className="px-4 py-3 font-medium">Edit</th>}
              </tr>
            </thead>
            <tbody>
              {accounts.map((account) => (
                <AccountRow account={account} canEdit={canEdit} key={account.id} />
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function statusBadgeClass(status: string) {
  switch (status) {
    case "posted":
      return "bg-emerald-50 text-emerald-800";
    case "void":
      return "bg-zinc-200 text-zinc-700";
    default:
      return "bg-amber-50 text-amber-800";
  }
}

async function EntryCard({
  accountById,
  canEdit,
  entry,
  lines,
}: {
  accountById: Map<
    string,
    { id: string; code: string; name: string; is_active: boolean }
  >;
  canEdit: boolean;
  entry: {
    id: string;
    entry_number: string;
    entry_date: string;
    description: string;
    reference: string | null;
    status: string;
    posted_at: string | null;
  };
  lines: {
    id: string;
    ledger_account_id: string;
    debit: number;
    credit: number;
    memo: string | null;
  }[];
}) {
  await io();
  const debitTotal = lines.reduce((sum, l) => sum + Number(l.debit), 0);
  const creditTotal = lines.reduce((sum, l) => sum + Number(l.credit), 0);
  const isDraft = entry.status === "draft";

  return (
    <article className="rounded-2xl border border-zinc-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{entry.entry_number}</h3>
            <span
              className={`inline-block rounded-full px-2.5 py-1 text-xs font-medium ${statusBadgeClass(entry.status)}`}
            >
              {journalEntryStatusLabels[entry.status] ?? entry.status}
            </span>
          </div>
          <p className="mt-1 text-sm text-zinc-600">
            {entry.entry_date} · {entry.description}
            {entry.reference ? ` · Ref: ${entry.reference}` : ""}
          </p>
        </div>
        <p className="text-right text-sm tabular-nums">
          <span className="block text-xs text-zinc-500">
            Dr {debitTotal.toFixed(2)} / Cr {creditTotal.toFixed(2)}
          </span>
          {entry.posted_at && (
            <span className="text-xs text-zinc-500">
              Posted {entry.posted_at.slice(0, 10)}
            </span>
          )}
        </p>
      </div>

      <div className="border-t border-zinc-100 px-5 py-3">
        <table className="w-full text-sm">
          <tbody>
            {lines.map((line) => {
              const account = accountById.get(line.ledger_account_id);
              return (
                <tr className="border-b border-zinc-50 last:border-0" key={line.id}>
                  <td className="py-2 pr-4 font-mono text-xs text-zinc-500">
                    {account?.code ?? "—"}
                  </td>
                  <td className="py-2 pr-4">
                    {account?.name ?? "Unknown account"}
                    {line.memo && (
                      <span className="ml-2 text-xs text-zinc-500">
                        {line.memo}
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-4 text-right tabular-nums">
                    {Number(line.debit) > 0 ? Number(line.debit).toFixed(2) : ""}
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {Number(line.credit) > 0 ? Number(line.credit).toFixed(2) : ""}
                  </td>
                  {canEdit && isDraft && (
                    <td className="py-2 pl-4 text-right">
                      <form action={deleteJournalLine}>
                        <input name="id" type="hidden" value={line.id} />
                        <button className="text-xs font-medium text-red-700 underline">
                          Remove
                        </button>
                      </form>
                    </td>
                  )}
                </tr>
              );
            })}
            {lines.length === 0 && (
              <tr>
                <td className="py-2 text-sm text-zinc-500">
                  No lines yet — add lines below, then post.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {canEdit && (
        <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 px-5 py-3">
          {isDraft && (
            <>
              <form
                action={setJournalEntryStatus}
                className="flex items-center gap-2"
              >
                <input name="id" type="hidden" value={entry.id} />
                <input name="status" type="hidden" value="posted" />
                <button className="min-h-9 rounded-lg bg-emerald-700 px-3 text-xs font-medium text-white hover:bg-emerald-600">
                  Post entry
                </button>
              </form>
              <form action={deleteJournalEntry}>
                <input name="id" type="hidden" value={entry.id} />
                <button className="min-h-9 rounded-lg border border-zinc-300 px-3 text-xs font-medium hover:bg-zinc-50">
                  Delete draft
                </button>
              </form>
            </>
          )}
          {entry.status === "posted" && (
            <form action={setJournalEntryStatus}>
              <input name="id" type="hidden" value={entry.id} />
              <input name="status" type="hidden" value="void" />
              <button className="min-h-9 rounded-lg border border-zinc-300 px-3 text-xs font-medium hover:bg-zinc-50">
                Void entry
              </button>
            </form>
          )}
        </div>
      )}

      {canEdit && isDraft && (
        <details className="border-t border-zinc-100 px-5 py-3">
          <summary className="cursor-pointer text-sm font-medium underline">
            Add a line
          </summary>
          <AddLineForm entryId={entry.id} />
        </details>
      )}
    </article>
  );
}

async function AddLineForm({ entryId }: { entryId: string }) {
  await io();
  const supabase = await createSupabaseServerClient();
  const { data: accounts } = await supabase
    .from("ledger_accounts")
    .select("id, code, name")
    .eq("is_active", true)
    .order("code");

  return (
    <form
      action={addJournalLine}
      className="mt-3 grid gap-3 md:grid-cols-[1fr_120px_120px_1fr_auto]"
    >
      <input name="journal_entry_id" type="hidden" value={entryId} />
      <select
        className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
        name="ledger_account_id"
        required
      >
        <option disabled value="">
          Account
        </option>
        {(accounts ?? []).map((account) => (
          <option key={account.id} value={account.id}>
            {account.code} — {account.name}
          </option>
        ))}
      </select>
      <input
        className="rounded-lg border border-zinc-300 px-3 py-2 text-sm"
        min="0"
        name="debit"
        placeholder="Debit"
        step="0.01"
        type="number"
      />
      <input
        className="rounded-lg border border-zinc-300 px-3 py-2 text-sm"
        min="0"
        name="credit"
        placeholder="Credit"
        step="0.01"
        type="number"
      />
      <input
        className="rounded-lg border border-zinc-300 px-3 py-2 text-sm"
        maxLength={500}
        name="memo"
        placeholder="Memo"
      />
      <button className="min-h-10 rounded-lg border border-zinc-300 px-4 text-sm font-medium hover:bg-zinc-50">
        Add
      </button>
    </form>
  );
}

async function AccountForm() {
  await io();
  return (
    <form
      action={createLedgerAccount}
      className="mt-4 grid gap-4 md:grid-cols-4"
    >
      <label className="space-y-2 text-sm font-medium">
        Code
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono"
          maxLength={20}
          name="code"
          placeholder="e.g. 1200"
          required
        />
      </label>
      <label className="space-y-2 text-sm font-medium md:col-span-2">
        Name
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2"
          maxLength={160}
          name="name"
          required
        />
      </label>
      <label className="space-y-2 text-sm font-medium">
        Type
        <select
          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2"
          name="account_type"
          required
        >
          {Object.entries(ledgerAccountTypeLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-2 text-sm font-medium md:col-span-3">
        Notes
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2"
          maxLength={2000}
          name="notes"
        />
      </label>
      <label className="flex items-center gap-2 self-end pb-2 text-sm font-medium">
        <input defaultChecked name="is_active" type="checkbox" value="on" />
        Active
      </label>
      <div className="md:col-span-4">
        <button className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-700">
          Create account
        </button>
      </div>
    </form>
  );
}

async function AccountRow({
  account,
  canEdit,
}: {
  account: {
    id: string;
    code: string;
    name: string;
    account_type: string;
    is_active: boolean;
    notes: string | null;
  };
  canEdit: boolean;
}) {
  await io();
  return (
    <tr className="border-b border-zinc-100 align-top">
      <td className="px-4 py-3 font-mono text-xs">{account.code}</td>
      <td className="px-4 py-3 font-medium">
        {account.name}
        {account.notes && (
          <p className="text-xs font-normal text-zinc-500">{account.notes}</p>
        )}
      </td>
      <td className="px-4 py-3">
        {ledgerAccountTypeLabels[account.account_type] ?? account.account_type}
      </td>
      <td className="px-4 py-3">{account.is_active ? "Yes" : "No"}</td>
      {canEdit && (
        <td className="px-4 py-3">
          <details>
            <summary className="cursor-pointer text-xs font-medium underline">
              Edit
            </summary>
            <form
              action={updateLedgerAccount}
              className="absolute z-10 mt-2 w-96 space-y-3 rounded-xl border border-zinc-200 bg-white p-4 shadow-lg"
            >
              <input name="id" type="hidden" value={account.id} />
              <label className="block space-y-1 text-sm font-medium">
                Code
                <input
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono"
                  defaultValue={account.code}
                  maxLength={20}
                  name="code"
                  required
                />
              </label>
              <label className="block space-y-1 text-sm font-medium">
                Name
                <input
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2"
                  defaultValue={account.name}
                  maxLength={160}
                  name="name"
                  required
                />
              </label>
              <label className="block space-y-1 text-sm font-medium">
                Type
                <select
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2"
                  defaultValue={account.account_type}
                  name="account_type"
                >
                  {Object.entries(ledgerAccountTypeLabels).map(
                    ([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    )
                  )}
                </select>
              </label>
              <label className="block space-y-1 text-sm font-medium">
                Notes
                <input
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2"
                  defaultValue={account.notes ?? ""}
                  maxLength={2000}
                  name="notes"
                />
              </label>
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  defaultChecked={account.is_active}
                  name="is_active"
                  type="checkbox"
                  value="on"
                />
                Active
              </label>
              <button className="min-h-10 w-full rounded-lg border border-zinc-300 px-4 text-sm font-medium hover:bg-zinc-50">
                Save changes
              </button>
            </form>
          </details>
        </td>
      )}
    </tr>
  );
}
