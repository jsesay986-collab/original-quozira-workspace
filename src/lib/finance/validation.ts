import { z } from "zod";

const currencySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Enter a three-letter currency code.")
  .default("USD");

const amountSchema = z
  .string()
  .regex(/^\d{1,10}(?:\.\d{1,2})?$/, "Enter an amount with up to 2 decimals.")
  .transform(Number)
  .refine((amount) => amount > 0, "Amount must be greater than zero.");

const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value ? value : null));

export const paymentSchema = z.object({
  received_on: z.iso.date(),
  client_id: z.uuid(),
  amount: amountSchema,
  currency: currencySchema,
  method: z.enum(["bank_transfer", "card", "mobile_money", "cash", "other"]),
  reference: nullableText(300),
  note: nullableText(5000),
  invoice_reference: nullableText(200),
});

export const paymentUpdateSchema = paymentSchema.extend({
  id: z.uuid(),
});

export const voidRecordSchema = z.object({
  id: z.uuid(),
  reason: z.string().trim().min(1).max(2000),
});

export const expenseSchema = z.object({
  expense_date: z.iso.date(),
  amount: amountSchema,
  currency: currencySchema,
  category_id: z.uuid(),
  payee: z.string().trim().min(1).max(200),
  paid_by: z.string().trim().min(1).max(200),
  note: nullableText(5000),
  client_id: z.union([z.uuid(), z.literal("")]).transform((value) => value || null),
});

export const expenseUpdateSchema = expenseSchema.extend({
  id: z.uuid(),
});

export const categorySchema = z.object({
  name: z.string().trim().min(1).max(120),
});

export const categoryUpdateSchema = categorySchema.extend({
  id: z.uuid(),
  is_active: z.enum(["on", "off"]).transform((value) => value === "on"),
});

export function formString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

