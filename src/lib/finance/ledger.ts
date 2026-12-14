import { z } from "zod";

export const ledgerAccountTypeLabels: Record<string, string> = {
  asset: "Asset",
  liability: "Liability",
  equity: "Equity",
  revenue: "Revenue",
  expense: "Expense",
};

export const journalEntryStatusLabels: Record<string, string> = {
  draft: "Draft",
  posted: "Posted",
  void: "Void",
};

const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value ? value : null));

export const ledgerAccountSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1)
    .max(20)
    .regex(/^[0-9A-Z][0-9A-Z.\-]{0,19}$/i, "Use letters, digits, dots or dashes."),
  name: z.string().trim().min(1).max(160),
  account_type: z.enum(["asset", "liability", "equity", "revenue", "expense"]),
  is_active: z
    .union([z.literal("on"), z.literal("off"), z.literal("")])
    .transform((value) => value === "on"),
  notes: nullableText(2000),
});

export const ledgerAccountUpdateSchema = ledgerAccountSchema.extend({
  id: z.uuid(),
});

const amountField = z
  .string()
  .trim()
  .regex(/^\d{1,12}(?:\.\d{1,2})?$/, "Enter an amount with up to 2 decimals.")
  .transform(Number);

export const journalLineSchema = z
  .object({
    ledger_account_id: z.uuid(),
    debit: amountField.or(z.literal("")).transform((v) => (v === "" ? 0 : v)),
    credit: amountField.or(z.literal("")).transform((v) => (v === "" ? 0 : v)),
    memo: nullableText(500),
  })
  .refine((line) => (line.debit > 0) !== (line.credit > 0), {
    message: "Each line needs either a debit or a credit, not both.",
  });

export const journalEntrySchema = z.object({
  entry_date: z.iso.date(),
  description: z.string().trim().min(1).max(300),
  reference: nullableText(120),
  lines: z.array(journalLineSchema).min(2).max(100),
});
