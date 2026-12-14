import { z } from "zod";
import type { LeaveRequestStatus } from "@/lib/supabase/database.types";

export const leaveStatusLabels: Record<LeaveRequestStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

export function canManageLeave(role: string): boolean {
  return role === "super_admin" || role === "admin" || role === "manager";
}

const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value ? value : null));

export const leaveRequestSchema = z
  .object({
    employee_id: z.uuid(),
    leave_type_id: z.uuid(),
    start_date: z.iso.date(),
    end_date: z.iso.date(),
    reason: nullableText(4000),
  })
  .refine((value) => value.end_date >= value.start_date, {
    message: "End date must be on or after the start date.",
    path: ["end_date"],
  });

export const leaveReviewSchema = z.object({
  id: z.uuid(),
  decision: z.enum(["approved", "rejected"]),
  review_note: nullableText(2000),
});

export const leaveTypeSchema = z.object({
  name: z.string().trim().min(1).max(120),
  is_paid: z
    .union([z.literal("on"), z.literal("off"), z.literal("")])
    .transform((value) => value === "on"),
  default_entitlement_days: z
    .string()
    .trim()
    .regex(/^\d{1,3}(?:\.\d)?$/, "Enter days with up to one decimal.")
    .or(z.literal(""))
    .transform((value) => (value === "" ? null : Number(value)))
    .refine(
      (value) => value === null || (value >= 0 && value <= 366),
      "Entitlement must be between 0 and 366 days."
    ),
  is_active: z
    .union([z.literal("on"), z.literal("off"), z.literal("")])
    .transform((value) => value === "on"),
});

export const leaveTypeUpdateSchema = leaveTypeSchema.extend({
  id: z.uuid(),
});
