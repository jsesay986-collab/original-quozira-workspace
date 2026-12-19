import { z } from "zod";

export const budgetSchema = z.object({
  name: z.string().trim().min(1).max(200),
  budget_year: z.coerce.number().int().min(2000).max(2100),
  budget_month: z
    .string()
    .trim()
    .regex(/^(0?[1-9]|1[0-2])$/, "Choose a month or leave annual.")
    .or(z.literal(""))
    .transform((value) => (value === "" ? null : Number(value))),
  expense_category_id: z
    .string()
    .trim()
    .uuid()
    .or(z.literal(""))
    .transform((value) => (value === "" ? null : value)),
  amount: z
    .string()
    .trim()
    .regex(/^\d{1,10}(\.\d{1,2})?$/, "Enter an amount up to two decimals.")
    .refine((value) => Number(value) > 0, "Enter an amount greater than zero."),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Use a three-letter currency code."),
  notes: z
    .string()
    .trim()
    .max(4000)
    .transform((value) => (value ? value : null)),
});

export const budgetStatusSchema = z.object({
  id: z.uuid(),
  status: z.enum(["approved", "closed"]),
});

export const budgetDetailsSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(200),
  amount: z
    .string()
    .trim()
    .regex(/^\d{1,10}(\.\d{1,2})?$/, "Enter an amount up to two decimals.")
    .refine((value) => Number(value) > 0, "Enter an amount greater than zero."),
  notes: z
    .string()
    .trim()
    .max(4000)
    .transform((value) => (value ? value : null)),
});

export function budgetPeriodLabel(budget: {
  budget_year: number;
  budget_month: number | null;
}) {
  if (budget.budget_month === null) return `FY ${budget.budget_year}`;
  return new Date(
    Date.UTC(budget.budget_year, budget.budget_month - 1, 1)
  ).toLocaleString("en", { month: "long", year: "numeric", timeZone: "UTC" });
}
