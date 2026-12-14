"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createJournalEntry } from "@/app/finance/ledger/actions";

type AccountOption = { id: string; code: string; name: string };

type LineState = {
  ledger_account_id: string;
  debit: string;
  credit: string;
  memo: string;
};

const emptyLine = (): LineState => ({
  ledger_account_id: "",
  debit: "",
  credit: "",
  memo: "",
});

export function JournalEntryForm({
  accounts,
}: {
  accounts: AccountOption[];
}) {
  const router = useRouter();
  const [entryDate, setEntryDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [description, setDescription] = useState("");
  const [reference, setReference] = useState("");
  const [lines, setLines] = useState<LineState[]>([emptyLine(), emptyLine()]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const totals = lines.reduce(
    (acc, line) => ({
      debit: acc.debit + (Number(line.debit) || 0),
      credit: acc.credit + (Number(line.credit) || 0),
    }),
    { debit: 0, credit: 0 }
  );
  const balanced =
    totals.debit > 0 && Math.abs(totals.debit - totals.credit) < 0.005;

  function updateLine(index: number, patch: Partial<LineState>) {
    setLines((current) =>
      current.map((line, i) => (i === index ? { ...line, ...patch } : line))
    );
  }

  async function submit() {
    setError(null);
    setSubmitting(true);
    const result = await createJournalEntry({
      entry_date: entryDate,
      description,
      reference,
      lines: lines.map((line) => ({
        ledger_account_id: line.ledger_account_id,
        debit: line.debit,
        credit: line.credit,
        memo: line.memo,
      })),
    });
    setSubmitting(false);
    if (result.ok) {
      setDescription("");
      setReference("");
      setLines([emptyLine(), emptyLine()]);
      router.refresh();
    } else {
      setError(result.error);
    }
  }

  return (
    <div className="mt-4 space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <label className="space-y-2 text-sm font-medium">
          Entry date
          <input
            className="w-full rounded-lg border border-zinc-300 px-3 py-2"
            onChange={(event) => setEntryDate(event.target.value)}
            type="date"
            value={entryDate}
          />
        </label>
        <label className="space-y-2 text-sm font-medium md:col-span-2">
          Description
          <input
            className="w-full rounded-lg border border-zinc-300 px-3 py-2"
            maxLength={300}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="e.g. Record monthly retainer invoice"
            value={description}
          />
        </label>
        <label className="space-y-2 text-sm font-medium md:col-span-3">
          Reference (optional)
          <input
            className="w-full rounded-lg border border-zinc-300 px-3 py-2"
            maxLength={120}
            onChange={(event) => setReference(event.target.value)}
            value={reference}
          />
        </label>
      </div>

      <div className="space-y-2">
        {lines.map((line, index) => (
          <div
            className="grid gap-2 rounded-xl border border-zinc-200 p-3 md:grid-cols-[1fr_130px_130px_1fr_40px]"
            key={index}
          >
            <select
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
              onChange={(event) =>
                updateLine(index, { ledger_account_id: event.target.value })
              }
              value={line.ledger_account_id}
            >
              <option disabled value="">
                Account
              </option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.code} — {account.name}
                </option>
              ))}
            </select>
            <input
              className="rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              min="0"
              onChange={(event) =>
                updateLine(index, { debit: event.target.value })
              }
              placeholder="Debit"
              step="0.01"
              type="number"
              value={line.debit}
            />
            <input
              className="rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              min="0"
              onChange={(event) =>
                updateLine(index, { credit: event.target.value })
              }
              placeholder="Credit"
              step="0.01"
              type="number"
              value={line.credit}
            />
            <input
              className="rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              maxLength={500}
              onChange={(event) =>
                updateLine(index, { memo: event.target.value })
              }
              placeholder="Line memo (optional)"
              value={line.memo}
            />
            <button
              aria-label="Remove line"
              className="rounded-lg border border-zinc-300 text-sm hover:bg-zinc-50 disabled:opacity-40"
              disabled={lines.length <= 2}
              onClick={() =>
                setLines((current) => current.filter((_, i) => i !== index))
              }
              type="button"
            >
              ×
            </button>
          </div>
        ))}
        <button
          className="text-sm font-medium text-zinc-700 underline"
          onClick={() => setLines((current) => [...current, emptyLine()])}
          type="button"
        >
          + Add line
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-sm">
        <span className="tabular-nums">
          Debits {totals.debit.toFixed(2)} · Credits {totals.credit.toFixed(2)}
        </span>
        <span
          className={
            balanced ? "text-emerald-700" : "text-amber-700"
          }
        >
          {balanced ? "Balanced" : "Out of balance"}
        </span>
      </div>

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}

      <button
        className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
        disabled={submitting || !balanced || !description.trim()}
        onClick={() => void submit()}
        type="button"
      >
        {submitting ? "Saving…" : "Save draft entry"}
      </button>
      <p className="text-xs text-zinc-500">
        Entries are saved as drafts. Post them from the journal list once
        reviewed — posting requires balanced lines and cannot be undone (void
        instead).
      </p>
    </div>
  );
}
