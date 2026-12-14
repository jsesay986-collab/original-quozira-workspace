import { z } from "zod";
import type {
  OfficeAssetCategory,
  OfficeAssetStatus,
  OfficeMeetingStatus,
  OfficePolicyCategory,
  OfficePolicyStatus,
  OfficeRsvp,
} from "@/lib/supabase/database.types";

export const assetStatusLabels: Record<OfficeAssetStatus, string> = {
  in_stock: "In stock",
  assigned: "Assigned",
  in_repair: "In repair",
  retired: "Retired",
};

export const assetCategoryLabels: Record<OfficeAssetCategory, string> = {
  equipment: "Equipment",
  furniture: "Furniture",
  vehicle: "Vehicle",
  device: "Device",
  other: "Other",
};

export const meetingStatusLabels: Record<OfficeMeetingStatus, string> = {
  scheduled: "Scheduled",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const rsvpLabels: Record<OfficeRsvp, string> = {
  pending: "Pending",
  accepted: "Accepted",
  declined: "Declined",
};

export function canManageOffice(role: string): boolean {
  return role === "super_admin" || role === "admin" || role === "manager";
}

const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value ? value : null));

const optionalUuid = z
  .string()
  .trim()
  .uuid()
  .or(z.literal(""))
  .transform((value) => (value === "" ? null : value));

export const assetSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    category: z.enum(["equipment", "furniture", "vehicle", "device", "other"]),
    serial_number: nullableText(120),
    status: z.enum(["in_stock", "assigned", "in_repair", "retired"]),
    assigned_to: optionalUuid,
    purchase_date: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .or(z.literal(""))
      .transform((value) => (value === "" ? null : value)),
    notes: nullableText(2000),
  })
  .superRefine((value, ctx) => {
    if (value.status === "assigned" && !value.assigned_to) {
      ctx.addIssue({
        code: "custom",
        path: ["assigned_to"],
        message: "Select an employee to assign this asset.",
      });
    }
  });

export const assetUpdateSchema = assetSchema.extend({
  id: z.uuid(),
});

const dateTimeLocal = z
  .string()
  .trim()
  .min(1, "Date and time are required.")
  .refine((v) => !Number.isNaN(Date.parse(v)), "Invalid date/time.");

export const meetingSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: nullableText(8000),
    starts_at: dateTimeLocal,
    ends_at: dateTimeLocal,
    location: nullableText(300),
    meeting_link: nullableText(500),
  })
  .refine((value) => Date.parse(value.ends_at) > Date.parse(value.starts_at), {
    message: "End time must be after the start time.",
    path: ["ends_at"],
  });

export const meetingStatusSchema = z.object({
  id: z.uuid(),
  status: z.enum(["scheduled", "completed", "cancelled"]),
});

export const attendeeSchema = z.object({
  meeting_id: z.uuid(),
  profile_id: z.uuid(),
});

export const rsvpSchema = z.object({
  id: z.uuid(),
  rsvp: z.enum(["pending", "accepted", "declined"]),
});

export const policyCategoryLabels: Record<OfficePolicyCategory, string> = {
  general: "General",
  hr: "HR",
  finance: "Finance",
  security: "Security",
  it: "IT",
  compliance: "Compliance",
  announcement: "Announcement",
};

export const policyStatusLabels: Record<OfficePolicyStatus, string> = {
  draft: "Draft",
  published: "Published",
  archived: "Archived",
};

const optionalDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.")
  .or(z.literal(""))
  .transform((value) => (value === "" ? null : value));

export const policySchema = z.object({
  title: z.string().trim().min(1).max(200),
  category: z.enum([
    "general",
    "hr",
    "finance",
    "security",
    "it",
    "compliance",
    "announcement",
  ]),
  body: z.string().trim().min(1).max(50000),
  effective_date: optionalDate,
  status: z.enum(["draft", "published", "archived"]).default("published"),
  version: z.coerce.number().int().min(1).optional(),
});

export const policyStatusUpdateSchema = z.object({
  id: z.uuid(),
  status: z.enum(["draft", "published", "archived"]),
});

export const policyAcknowledgeSchema = z.object({
  policy_id: z.uuid(),
  policy_version: z.coerce.number().int().min(1),
});
