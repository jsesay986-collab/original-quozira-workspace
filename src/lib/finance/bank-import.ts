import { z } from "zod";
import { bankTransactionCategoryLabels } from "@/lib/finance/bank";

export const MAX_IMPORT_ROWS = 1000;

export const bankImportRowSchema = z.object({
  transaction_date: z.iso.date(),
  description: z.string().trim().min(1).max(300),
  amount: z
    .string()
    .regex(/^-?\d{1,12}(?:\.\d{1,2})?$/, "Invalid amount.")
    .transform(Number)
    .refine((value) => value !== 0, "Amount cannot be zero."),
  category: z
    .enum([
      "client_payment",
      "supplier_payment",
      "transfer",
      "bank_fee",
      "interest",
      "payroll",
      "tax",
      "other",
    ])
    .default("other"),
  reference: z
    .string()
    .trim()
    .max(120)
    .transform((value) => (value ? value : null)),
});

export const bankImportSchema = z.object({
  bank_account_id: z.uuid(),
  file_name: z.string().trim().min(1).max(300),
  rows: z.array(bankImportRowSchema).min(1).max(MAX_IMPORT_ROWS),
});

export type BankImportRow = z.input<typeof bankImportRowSchema>;
export type BankImportPayload = z.input<typeof bankImportSchema>;

export { bankTransactionCategoryLabels };
