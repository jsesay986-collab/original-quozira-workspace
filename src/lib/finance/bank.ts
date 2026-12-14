import { z } from "zod";
import type {
  BankAccountType,
  BankTransactionCategory,
} from "@/lib/supabase/database.types";

export const bankAccountTypeLabels: Record<BankAccountType, string> = {
  checking: "Checking",
  savings: "Savings",
  credit_card: "Credit card",
  cash: "Cash",
  other: "Other",
};

export const bankTransactionCategoryLabels: Record<
  BankTransactionCategory,
  string
> = {
  client_payment: "Client payment",
  supplier_payment: "Supplier payment",
  transfer: "Transfer",
  bank_fee: "Bank fee",
  interest: "Interest",
  payroll: "Payroll",
  tax: "Tax",
  other: "Other",
};

const currencySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Enter a three-letter currency code.")
  .default("USD");

const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value ? value : null));

const balanceSchema = z
  .string()
  .regex(/^-?\d{1,12}(?:\.\d{1,2})?$/, "Enter an amount with up to 2 decimals.")
  .transform(Number);

const signedAmountSchema = z
  .string()
  .regex(/^-?\d{1,12}(?:\.\d{1,2})?$/, "Enter a non-zero amount with up to 2 decimals.")
  .transform(Number)
  .refine((amount) => amount !== 0, "Amount cannot be zero.");

export const bankAccountSchema = z.object({
  name: z.string().trim().min(1).max(120),
  bank_name: nullableText(160),
  account_number: nullableText(60),
  account_type: z.enum(["checking", "savings", "credit_card", "cash", "other"]),
  currency: currencySchema,
  opening_balance: balanceSchema,
  opening_balance_date: z
    .union([z.iso.date(), z.literal("")])
    .transform((value) => value || null),
  is_active: z
    .union([z.literal("on"), z.literal("off"), z.literal("")])
    .transform((value) => value === "on"),
  notes: nullableText(4000),
});

export const bankAccountUpdateSchema = bankAccountSchema.extend({
  id: z.uuid(),
});

export const bankTransactionSchema = z.object({
  bank_account_id: z.uuid(),
  transaction_date: z.iso.date(),
  description: z.string().trim().min(1).max(300),
  amount: signedAmountSchema,
  category: z.enum([
    "client_payment",
    "supplier_payment",
    "transfer",
    "bank_fee",
    "interest",
    "payroll",
    "tax",
    "other",
  ]),
  reference: nullableText(120),
  matched_invoice_id: z
    .union([z.uuid(), z.literal("")])
    .transform((value) => value || null),
  notes: nullableText(4000),
});

export const bankTransactionUpdateSchema = bankTransactionSchema.extend({
  id: z.uuid(),
});
