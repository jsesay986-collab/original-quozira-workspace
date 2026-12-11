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

const subscriptionDateRange = {
  startDate: z.iso.date(),
  endDate: z.iso.date().nullable(),
};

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
  | "hourlyRateUsd"
  | "startDate"
  | "endDate"
  | "status";
