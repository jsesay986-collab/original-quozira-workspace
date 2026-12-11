import { z } from "zod";
import type { ServiceCategory } from "@/lib/supabase/database.types";

export const serviceCategories = [
  "customer_care",
  "customer_experience",
  "business_operations",
  "quality_assurance",
  "digital_ai",
  "bookkeeping",
] as const satisfies readonly ServiceCategory[];

export const serviceCategoryLabels: Record<ServiceCategory, string> = {
  customer_care: "Customer care",
  customer_experience: "Customer experience",
  business_operations: "Business operations",
  quality_assurance: "Quality assurance",
  digital_ai: "Digital and AI services",
  bookkeeping: "Bookkeeping",
};

export const serviceRateSchema = z
  .string()
  .trim()
  .regex(/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/, {
    error: "Enter a rate with up to two decimal places.",
  })
  .transform(Number);

export const serviceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: "Enter a service name." })
    .max(160, { error: "Service names must be 160 characters or fewer." }),
  category: z.enum(serviceCategories),
  description: z
    .string()
    .trim()
    .max(4000, { error: "Descriptions must be 4,000 characters or fewer." }),
  hourlyRateUsd: serviceRateSchema,
  active: z.boolean(),
});

export type ServiceField = keyof z.input<typeof serviceSchema>;
export type ServiceFormValues = z.output<typeof serviceSchema>;
