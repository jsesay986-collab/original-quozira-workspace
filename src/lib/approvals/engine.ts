import { z } from "zod";
import type { ApprovalRequestStatus } from "@/lib/supabase/database.types";

export const approvalStatusLabels: Record<ApprovalRequestStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

export function canManageApprovals(role: string): boolean {
  return role === "super_admin" || role === "admin" || role === "manager";
}

const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value ? value : null));

const optionalAmount = z
  .string()
  .trim()
  .regex(/^$|^\d{1,12}(?:\.\d{1,2})?$/, "Enter an amount with up to 2 decimals.")
  .transform((value) => (value === "" ? null : Number(value)));

export const approvalRequestSchema = z.object({
  entity_type: z.string().trim().min(1).max(60),
  entity_id: z.uuid(),
  title: z.string().trim().min(1).max(300),
  amount: optionalAmount,
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Enter a three-letter currency code.")
    .default("USD"),
});

export const approvalDecisionSchema = z.object({
  id: z.uuid(),
  decision: z.enum(["approved", "rejected", "cancelled"]),
  decision_note: nullableText(2000),
});

export const approvalRuleSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    entity_type: z.string().trim().min(1).max(60),
    min_amount: optionalAmount,
    max_amount: optionalAmount,
    approver_role: z.enum(["admin", "manager"]).default("manager"),
    priority: z
      .string()
      .trim()
      .regex(/^\d{1,6}$/, "Enter a whole number priority.")
      .transform(Number)
      .refine((value) => value <= 999999, "Priority is too large."),
    is_active: z
      .union([z.literal("on"), z.literal("off"), z.literal("")])
      .transform((value) => value === "on"),
  })
  .refine(
    (value) =>
      value.min_amount === null ||
      value.max_amount === null ||
      value.min_amount <= value.max_amount,
    { message: "Minimum amount cannot exceed maximum amount.", path: ["max_amount"] }
  );

export const approvalRuleUpdateSchema = approvalRuleSchema.extend({
  id: z.uuid(),
});
