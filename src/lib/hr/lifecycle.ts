import { z } from "zod";
import type {
  HrCandidateStage,
  HrJobOpeningStatus,
  HrOnboardingCategory,
  HrReviewStatus,
} from "@/lib/supabase/database.types";

export const jobOpeningStatusLabels: Record<HrJobOpeningStatus, string> = {
  draft: "Draft",
  open: "Open",
  on_hold: "On hold",
  closed: "Closed",
};

export const candidateStageLabels: Record<HrCandidateStage, string> = {
  applied: "Applied",
  screening: "Screening",
  interview: "Interview",
  offer: "Offer",
  hired: "Hired",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

export const candidateStageOrder: HrCandidateStage[] = [
  "applied",
  "screening",
  "interview",
  "offer",
];

export const onboardingCategoryLabels: Record<HrOnboardingCategory, string> = {
  general: "General",
  it: "IT",
  hr: "HR",
  finance: "Finance",
  compliance: "Compliance",
};

export const reviewStatusLabels: Record<HrReviewStatus, string> = {
  draft: "Draft",
  submitted: "Submitted",
  acknowledged: "Acknowledged",
};

export function canManageHr(role: string): boolean {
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

export const jobOpeningSchema = z.object({
  title: z.string().trim().min(1).max(200),
  department: nullableText(120),
  description: nullableText(8000),
  hiring_manager_id: optionalUuid,
});

export const jobOpeningStatusSchema = z.object({
  id: z.uuid(),
  status: z.enum(["draft", "open", "on_hold", "closed"]),
  opened_at: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .or(z.literal(""))
    .transform((value) => (value === "" ? null : value)),
  closed_at: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .or(z.literal(""))
    .transform((value) => (value === "" ? null : value)),
});

export const candidateSchema = z.object({
  job_opening_id: optionalUuid,
  full_name: z.string().trim().min(1).max(200),
  email: nullableText(320),
  phone: nullableText(60),
  position: z.string().trim().min(1).max(200),
  source: nullableText(120),
});

export const candidateStageSchema = z
  .object({
    id: z.uuid(),
    stage: z.enum([
      "applied",
      "screening",
      "interview",
      "offer",
      "hired",
      "rejected",
      "withdrawn",
    ]),
    stage_note: nullableText(2000),
    employee_id: optionalUuid,
  })
  .superRefine((value, ctx) => {
    if (value.stage === "hired" && !value.employee_id) {
      ctx.addIssue({
        code: "custom",
        path: ["employee_id"],
        message: "Select the employee profile for a hired candidate.",
      });
    }
    if (
      (value.stage === "rejected" || value.stage === "withdrawn") &&
      !value.stage_note
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["stage_note"],
        message: "A note is required when rejecting or withdrawing.",
      });
    }
  });

export const onboardingItemSchema = z.object({
  employee_id: z.uuid(),
  label: z.string().trim().min(1).max(300),
  category: z.enum(["general", "it", "hr", "finance", "compliance"]),
  is_required: z
    .union([z.literal("on"), z.literal("off"), z.literal("")])
    .transform((value) => value === "on"),
  due_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .or(z.literal(""))
    .transform((value) => (value === "" ? null : value)),
});

export const onboardingToggleSchema = z.object({
  id: z.uuid(),
  is_done: z.union([z.literal("true"), z.literal("false")]),
});

export const reviewSchema = z.object({
  employee_id: z.uuid(),
  review_period: z.string().trim().min(1).max(120),
  rating: z
    .string()
    .trim()
    .regex(/^[1-5]$/, "Rating must be between 1 and 5.")
    .or(z.literal(""))
    .transform((value) => (value === "" ? null : Number(value))),
  goals: nullableText(8000),
  strengths: nullableText(8000),
  improvements: nullableText(8000),
});

export const reviewUpdateSchema = z.object({
  id: z.uuid(),
  rating: z
    .string()
    .trim()
    .regex(/^[1-5]$/, "Rating must be between 1 and 5.")
    .or(z.literal(""))
    .transform((value) => (value === "" ? null : Number(value))),
  goals: nullableText(8000),
  strengths: nullableText(8000),
  improvements: nullableText(8000),
});
