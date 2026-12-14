"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { importBankStatement } from "@/app/finance/bank/import-actions";
import { bankTransactionCategoryLabels } from "@/lib/finance/bank";
import type { BankAccount } from "@/lib/finance/data";
import type { BankImportRow } from "@/lib/finance/bank-import";

type ParsedRow = {
  transaction_date: string;
  description: string;
  amount: string;
  category: keyof typeof bankTransactionCategoryLabels;
  reference: string;
  raw: string;
};

type ColumnMap = {
  date: number;
  description: number;
  amount: number | null;
  debit: number | null;
  credit: number | null;
  reference: number | null;
};

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field);
      field = "";
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
    } else {
      field += char;
    }
  }
  row.push(field);
  if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  return rows;
}

function normalizeDate(value: string): string | null {
  const trimmed = value.trim();
  const iso = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    const [, y, m, d] = iso;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  const slash = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (slash) {
    const [, a, b, yRaw] = slash;
    const y = yRaw.length === 2 ? `20${yRaw}` : yRaw;
    const first = Number(a);
    const second = Number(b);
    // Ambiguous slash dates: treat the larger first component as the day.
    const day = first > 12 ? first : second;
    const month = first > 12 ? second : first;
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  return null;
}

function parseAmount(value: string): number | null {
  let text = value.trim();
  if (!text) return null;
  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }
  text = text.replace(/[$€£,\s]/g, "");
  if (!/^-?\d+(?:\.\d+)?$/.test(text)) return null;
  let amount = Number(text);
  if (negative) amount = -Math.abs(amount);
  if (!Number.isFinite(amount)) return null;
  return Math.round(amount * 100) / 100;
}

function guessCategory(description: string): ParsedRow["category"] {
  const text = description.toLowerCase();
  if (/fee|charge|service/.test(text)) return "bank_fee";
  if (/interest/.test(text)) return "interest";
  if (/transfer|wire/.test(text)) return "transfer";
  if (/payroll|salary|wage/.test(text)) return "payroll";
  if (/\btax\b|vat|gst/.test(text)) return "tax";
  if (/client|invoice|payment received|receipt/.test(text))
    return "client_payment";
  return "other";
}

function findColumn(headers: string[], patterns: RegExp[]): number | null {
  const lower = headers.map((h) => h.trim().toLowerCase());
  for (const pattern of patterns) {
    const index = lower.findIndex((h) => pattern.test(h));
    if (index >= 0) return index;
  }
  return null;
}

function detectMapping(headers: string[]): ColumnMap {
  const amount = findColumn(headers, [
    /^amount$/,
    /amount/,
    /^total$/,
    /value/,
  ]);
  const debit = findColumn(headers, [/^debit/, /withdrawal/, /^money out/]);
  const credit = findColumn(headers, [/^credit/, /deposit/, /^money in/]);
  return {
    date: findColumn(headers, [
      /^date$/,
      /transaction date/,
      /posting date/,
      /value date/,
      /^date/,
    ]) ?? 0,
    description: findColumn(headers, [
      /^description$/,
      /description/,
      /details/,
      /narrative/,
      /payee/,
      /memo/,
      /name/,
    ]) ?? Math.min(1, headers.length - 1),
    amount,
    debit,
    credit,
    reference: findColumn(headers, [/reference/, /^ref\b/, /check/, /confirmation/]),
  };
}

export function BankImportForm({
  accounts,
}: {
  accounts: BankAccount[];
}) {
  const router = useRouter();
  const [accountId, setAccountId] = useState("");
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [skipped, setSkipped] = useState(0);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<ColumnMap | null>(null);
  const [status, setStatus] = useState<{
    kind: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeAccounts = useMemo(
    () => accounts.filter((account) => account.is_active),
    [accounts]
  );

  async function handleFile(file: File) {
    setStatus(null);
    setRows([]);
    setSkipped(0);
    setHeaders([]);
    setMapping(null);
    setFileName(file.name);

    const text = await file.text();
    const table = parseCsv(text);
    if (table.length < 2) {
      setStatus({ kind: "error", text: "The file does not contain any data rows." });
      return;
    }

    const head = table[0].map((cell) => cell.trim());
    const looksLikeHeader = head.some((cell) =>
      /date|description|amount|debit|credit|detail|reference/i.test(cell)
    );
    const headerRow = looksLikeHeader ? head : table[0].map((_, i) => `Column ${i + 1}`);
    const dataRows = looksLikeHeader ? table.slice(1) : table;

    const detected = detectMapping(headerRow);
    setHeaders(headerRow);
    setMapping(detected);

    const parsed: ParsedRow[] = [];
    let bad = 0;
    for (const cells of dataRows) {
      const get = (index: number | null) =>
        index === null ? "" : (cells[index] ?? "").trim();
      const date = normalizeDate(get(detected.date));
      const description = get(detected.description);
      let amount: number | null = null;
      if (detected.amount !== null) {
        amount = parseAmount(get(detected.amount));
      } else if (detected.debit !== null || detected.credit !== null) {
        const debit = parseAmount(get(detected.debit)) ?? 0;
        const credit = parseAmount(get(detected.credit)) ?? 0;
        amount = Math.round((credit - debit) * 100) / 100;
      }
      if (!date || !description || amount === null || amount === 0) {
        bad += 1;
        continue;
      }
      parsed.push({
        transaction_date: date,
        description: description.slice(0, 300),
        amount: amount.toFixed(2),
        category: guessCategory(description),
        reference: get(detected.reference).slice(0, 120),
        raw: cells.join(" | ").slice(0, 200),
      });
    }

    setRows(parsed.slice(0, 1000));
    setSkipped(bad + Math.max(0, parsed.length - 1000));
    if (parsed.length === 0) {
      setStatus({
        kind: "error",
        text: "No usable rows found. Check that the file has a date, description and amount columns.",
      });
    } else {
      setStatus({
        kind: "info",
        text: `${parsed.length} row${parsed.length === 1 ? "" : "s"} ready to import${skipped ? ` (${skipped} skipped)` : ""}.`,
      });
    }
  }

  async function submit() {
    if (!accountId || rows.length === 0 || submitting) return;
    setSubmitting(true);
    setStatus(null);
    const payload = {
      bank_account_id: accountId,
      file_name: fileName || "statement.csv",
      rows: rows.map(
        (row): BankImportRow => ({
          transaction_date: row.transaction_date,
          description: row.description,
          amount: row.amount,
          category: row.category,
          reference: row.reference,
        })
      ),
    };
    const result = await importBankStatement(payload);
    setSubmitting(false);
    if (result.ok) {
      setStatus({
        kind: "success",
        text: `Imported ${result.imported} transaction${result.imported === 1 ? "" : "s"}.`,
      });
      setRows([]);
      setFileName("");
      router.refresh();
    } else {
      setStatus({ kind: "error", text: result.error });
    }
  }

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold">Import a bank statement (CSV)</h2>
      <p className="mt-1 text-sm text-zinc-600">
        Upload a CSV export from your bank. Columns are detected automatically;
        rows with a date, description and non-zero amount are imported as
        unreconciled transactions.
      </p>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <label className="space-y-2 text-sm font-medium">
          Account
          <select
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2"
            onChange={(event) => setAccountId(event.target.value)}
            value={accountId}
          >
            <option disabled value="">
              Choose an account
            </option>
            {activeAccounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name} ({account.currency})
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-2 text-sm font-medium md:col-span-2">
          Statement file (.csv)
          <input
            accept=".csv,text/csv"
            className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void handleFile(file);
            }}
            type="file"
          />
        </label>
      </div>

      {status && (
        <p
          className={`mt-4 rounded-lg border p-3 text-sm ${
            status.kind === "error"
              ? "border-red-200 bg-red-50 text-red-800"
              : status.kind === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-zinc-200 bg-zinc-50 text-zinc-700"
          }`}
        >
          {status.text}
        </p>
      )}

      {rows.length > 0 && (
        <div className="mt-4 space-y-3">
          <div className="overflow-x-auto rounded-xl border border-zinc-200">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-left text-xs uppercase tracking-wide text-zinc-500">
                  <th className="px-3 py-2 font-medium">Date</th>
                  <th className="px-3 py-2 font-medium">Description</th>
                  <th className="px-3 py-2 font-medium">Category</th>
                  <th className="px-3 py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 10).map((row, index) => (
                  <tr className="border-b border-zinc-100" key={index}>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {row.transaction_date}
                    </td>
                    <td className="max-w-72 truncate px-3 py-2">
                      {row.description}
                    </td>
                    <td className="px-3 py-2">
                      {bankTransactionCategoryLabels[row.category]}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {row.amount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length > 10 && (
            <p className="text-xs text-zinc-500">
              Showing first 10 of {rows.length} rows.
            </p>
          )}
          <button
            className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
            disabled={!accountId || submitting}
            onClick={() => void submit()}
            type="button"
          >
            {submitting
              ? "Importing…"
              : `Import ${rows.length} transaction${rows.length === 1 ? "" : "s"}`}
          </button>
        </div>
      )}

      {headers.length > 0 && mapping && (
        <p className="mt-3 text-xs text-zinc-500">
          Detected columns: date = {headers[mapping.date] ?? "?"},{" "}
          description = {headers[mapping.description] ?? "?"},{" "}
          {mapping.amount !== null
            ? `amount = ${headers[mapping.amount]}`
            : `debit = ${headers[mapping.debit ?? -1] ?? "?"}, credit = ${headers[mapping.credit ?? -1] ?? "?"}`}
          {mapping.reference !== null &&
            `, reference = ${headers[mapping.reference]}`}
          . If the detection looks wrong, adjust the CSV headers and re-upload.
        </p>
      )}
    </section>
  );
}
