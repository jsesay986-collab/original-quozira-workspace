import { z } from "zod";
import { serviceRateSchema } from "@/lib/admin/services";
import type { SubscriptionStatus } from "@/lib/supabase/database.types";

const hoursPerMonthSchema = z
  .string()
  .trim()
  .regex(/^(?:0|[1-9]\d{0,5})(?:\.\d{1,2})?$/, {
    error: "Enter hours with up to two decimal places.",
  })
  .transform(Number)
  .refine((hours) => hours > 0, {
    error: "Monthly hours must be greater than zero.",
  });

const approvedSubscriptionRateSchema = serviceRateSchema.refine(
  (rate) => rate > 0,
  { error: "Enter a non-zero, approved hourly rate." }
);

const packageHoursSchema = z
  .string()
  .trim()
  .regex(/^(?:0|[1-9]\d{0,5})(?:\.\d{1,2})?$/, {
    error: "Enter hours with up to two decimal places.",
  })
  .transform(Number)
  .refine((hours) => hours > 0, {
    error: "Package hours must be greater than zero.",
  });

const subscriptionDateRange = {
  startDate: z.iso.date(),
  endDate: z.iso.date().nullable(),
};

export const createServicePackageSchema = z
  .object({
    clientId: z.uuid(),
    serviceId: z.uuid(),
    hours: packageHoursSchema,
    billingCycle: z.enum(["monthly", "one_time"]),
    agentId: z.uuid(),
    dueDate: z.iso.date(),
    numberPrefix: z.string().trim().min(1).max(20).nullable(),
    ...subscriptionDateRange,
  })
  .refine(
    ({ startDate, endDate }) => endDate === null || endDate >= startDate,
    {
      error: "The end date must be on or after the start date.",
      path: ["endDate"],
    }
  )
  .refine(({ startDate, dueDate }) => dueDate >= startDate, {
    error: "The invoice due date must be on or after the service start date.",
    path: ["dueDate"],
  })
  .refine(
    ({ billingCycle, startDate, endDate }) =>
      billingCycle !== "monthly" ||
      (endDate !== null && endDate.slice(0, 7) === startDate.slice(0, 7)),
    {
      error:
        "A monthly package needs an end date in the same calendar month. Create a new invoice for each renewal.",
      path: ["endDate"],
    }
  );

export const createSubscriptionSchema = z
  .object({
    clientId: z.uuid(),
    serviceId: z.uuid(),
    hoursPerMonth: hoursPerMonthSchema,
    ...subscriptionDateRange,
  })
  .refine(
    ({ startDate, endDate }) => endDate === null || endDate >= startDate,
    {
      error: "The end date must be on or after the start date.",
      path: ["endDate"],
    }
  );

export const updateSubscriptionSchema = z
  .object({
    subscriptionId: z.uuid(),
    hoursPerMonth: hoursPerMonthSchema,
    hourlyRateUsd: approvedSubscriptionRateSchema,
    ...subscriptionDateRange,
    status: z.enum(["active", "paused", "ended"]),
  })
  .refine(
    ({ startDate, endDate }) => endDate === null || endDate >= startDate,
    {
      error: "The end date must be on or after the start date.",
      path: ["endDate"],
    }
  );

export const subscriptionStatuses = [
  "active",
  "paused",
  "ended",
] as const satisfies readonly SubscriptionStatus[];

export const subscriptionStatusLabels: Record<SubscriptionStatus, string> = {
  active: "Active",
  paused: "Paused",
  ended: "Ended",
};

export type SubscriptionFormField =
  | "clientId"
  | "serviceId"
  | "hoursPerMonth"
  | "hours"
  | "billingCycle"
  | "agentId"
  | "dueDate"
  | "numberPrefix"
  | "hourlyRateUsd"
  | "startDate"
  | "endDate"
  | "status";
