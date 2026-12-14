import { z } from "zod";
import type { AppRole } from "@/lib/supabase/database.types";
import type {
  CrmActivityType,
  CrmBillingCycle,
  CrmContractStatus,
  CrmLeadSource,
  CrmLeadStatus,
  CrmOpportunityStage,
} from "@/lib/supabase/database.types";

export function canManageCrm(role: AppRole): boolean {
  return role === "super_admin" || role === "admin" || role === "manager";
}

export const crmLeadStatuses = [
  "new",
  "contacted",
  "qualified",
  "proposal_sent",
  "negotiation",
  "won",
  "lost",
] as const satisfies readonly CrmLeadStatus[];

export const crmLeadStatusLabels: Record<CrmLeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  proposal_sent: "Proposal sent",
  negotiation: "Negotiation",
  won: "Won",
  lost: "Lost",
};

export const crmLeadSources = [
  "website",
  "referral",
  "linkedin",
  "email",
  "phone",
  "event",
  "other",
  "manual",
] as const satisfies readonly CrmLeadSource[];

export const crmLeadSourceLabels: Record<CrmLeadSource, string> = {
  website: "Website",
  referral: "Referral",
  linkedin: "LinkedIn",
  email: "Email",
  phone: "Phone",
  event: "Event",
  other: "Other",
  manual: "Manual entry",
};

export const crmOpportunityStages = [
  "new",
  "contacted",
  "discovery",
  "qualified",
  "proposal",
  "quotation_sent",
  "negotiation",
  "contract_sent",
  "won",
  "lost",
] as const satisfies readonly CrmOpportunityStage[];

export const crmOpportunityStageLabels: Record<CrmOpportunityStage, string> = {
  new: "New",
  contacted: "Contacted",
  discovery: "Discovery",
  qualified: "Qualified",
  proposal: "Proposal",
  quotation_sent: "Quotation sent",
  negotiation: "Negotiation",
  contract_sent: "Contract sent",
  won: "Won",
  lost: "Lost",
};

export const crmActivityTypes = [
  "call",
  "email",
  "meeting",
  "note",
  "follow_up",
  "other",
] as const satisfies readonly CrmActivityType[];

export const crmActivityTypeLabels: Record<CrmActivityType, string> = {
  call: "Call",
  email: "Email",
  meeting: "Meeting",
  note: "Note",
  follow_up: "Follow-up",
  other: "Other",
};

export const crmContractStatuses = [
  "draft",
  "internal_review",
  "approved",
  "sent",
  "awaiting_signature",
  "signed",
  "active",
  "expiring",
  "renewed",
  "suspended",
  "terminated",
] as const satisfies readonly CrmContractStatus[];

export const crmContractStatusLabels: Record<CrmContractStatus, string> = {
  draft: "Draft",
  internal_review: "Internal review",
  approved: "Approved",
  sent: "Sent",
  awaiting_signature: "Awaiting signature",
  signed: "Signed",
  active: "Active",
  expiring: "Expiring",
  renewed: "Renewed",
  suspended: "Suspended",
  terminated: "Terminated",
};

export const crmBillingCycles = [
  "one_time",
  "weekly",
  "monthly",
  "quarterly",
  "yearly",
] as const satisfies readonly CrmBillingCycle[];

export const crmBillingCycleLabels: Record<CrmBillingCycle, string> = {
  one_time: "One time",
  weekly: "Weekly",
  monthly: "Monthly",
  quarterly: "Quarterly",
  yearly: "Yearly",
};

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : null));

const nullableUuid = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : null))
  .pipe(z.uuid().nullable());

const optionalNumber = z.preprocess(
  (value) => {
    if (value === "" || value === undefined || value === null) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : value;
  },
  z.number().min(0).nullable()
);

const optionalProbability = z.preprocess(
  (value) => {
    if (value === "" || value === undefined || value === null) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : value;
  },
  z.number().int().min(0).max(100).nullable()
);

const optionalNoticeDays = z.preprocess(
  (value) => {
    if (value === "" || value === undefined || value === null) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : value;
  },
  z.number().int().min(0).max(365).nullable()
);

const optionalDate = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : null))
  .pipe(z.iso.date().nullable());

export const createCrmLeadSchema = z.object({
  companyName: z
    .string()
    .trim()
    .min(1, { error: "Enter the company name." })
    .max(200),
  contactName: optionalText(200),
  email: optionalText(320),
  phone: optionalText(60),
  website: optionalText(500),
  country: optionalText(120),
  source: z.enum(crmLeadSources),
  estimatedValueUsd: optionalNumber,
  assignedTo: nullableUuid,
  notes: optionalText(8000),
});

export const updateCrmLeadStatusSchema = z
  .object({
    leadId: z.uuid(),
    status: z.enum(crmLeadStatuses),
    convertedClientId: nullableUuid,
    lostReason: optionalText(2000),
    assignedTo: nullableUuid,
    notes: optionalText(8000),
  })
  .superRefine((value, context) => {
    if (value.status === "won" && !value.convertedClientId) {
      context.addIssue({
        code: "custom",
        path: ["convertedClientId"],
        message: "Link the client company this lead converted into.",
      });
    }
    if (value.status === "lost" && !value.lostReason) {
      context.addIssue({
        code: "custom",
        path: ["lostReason"],
        message: "Record why this lead was lost.",
      });
    }
  });

export const createCrmOpportunitySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, { error: "Enter the opportunity name." })
      .max(200),
    leadId: nullableUuid,
    clientId: nullableUuid,
    stage: z.enum(crmOpportunityStages),
    expectedValue: optionalNumber,
    currency: z
      .string()
      .trim()
      .regex(/^[A-Z]{3}$/, { error: "Use a three-letter currency code." }),
    probability: optionalProbability,
    expectedCloseDate: optionalDate,
    assignedTo: nullableUuid,
    nextAction: optionalText(500),
    followUpDate: optionalDate,
    lostReason: optionalText(2000),
    notes: optionalText(8000),
  })
  .superRefine((value, context) => {
    if (value.stage === "lost" && !value.lostReason) {
      context.addIssue({
        code: "custom",
        path: ["lostReason"],
        message: "Record why this opportunity was lost.",
      });
    }
  });

export const updateCrmOpportunityStageSchema = z
  .object({
    opportunityId: z.uuid(),
    stage: z.enum(crmOpportunityStages),
    lostReason: optionalText(2000),
    nextAction: optionalText(500),
    followUpDate: optionalDate,
    probability: optionalProbability,
  })
  .superRefine((value, context) => {
    if (value.stage === "lost" && !value.lostReason) {
      context.addIssue({
        code: "custom",
        path: ["lostReason"],
        message: "Record why this opportunity was lost.",
      });
    }
  });

export const createCrmActivitySchema = z
  .object({
    leadId: nullableUuid,
    opportunityId: nullableUuid,
    clientId: nullableUuid,
    activityType: z.enum(crmActivityTypes),
    subject: z
      .string()
      .trim()
      .min(1, { error: "Enter a short subject." })
      .max(200),
    body: z.string().trim().max(8000).optional().default(""),
  })
  .refine(
    (value) =>
      Boolean(value.leadId || value.opportunityId || value.clientId),
    { message: "Link the activity to a lead, opportunity or client." }
  );

export const createCrmContractSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, { error: "Enter the contract title." })
      .max(200),
    clientId: z.uuid({ error: "Choose the client company." }),
    leadId: nullableUuid,
    opportunityId: nullableUuid,
    status: z.enum(crmContractStatuses),
    startDate: optionalDate,
    endDate: optionalDate,
    contractValue: optionalNumber,
    currency: z
      .string()
      .trim()
      .regex(/^[A-Z]{3}$/, { error: "Use a three-letter currency code." }),
    billingCycle: z
      .enum(["", ...crmBillingCycles])
      .optional()
      .transform((value) => (value ? value : null)),
    renewalDate: optionalDate,
    cancellationNoticeDays: optionalNoticeDays,
    notes: optionalText(8000),
  })
  .refine(
    (value) =>
      !value.startDate || !value.endDate || value.endDate >= value.startDate,
    {
      path: ["endDate"],
      message: "The end date cannot be before the start date.",
    }
  );

export const updateCrmContractStatusSchema = z.object({
  contractId: z.uuid(),
  status: z.enum(crmContractStatuses),
});

export type CrmActionState = {
  message?: string;
  success?: boolean;
};
