import { z } from "zod";

const timeEntryHoursSchema = z
  .string()
  .trim()
  .regex(/^(?:0|(?:[1-9]|1\d|2[0-3])(?:\.\d{1,2})?|24(?:\.0{1,2})?)$/, {
    error: "Enter hours from 0.01 to 24, with up to two decimal places.",
  })
  .transform(Number)
  .refine((hours) => hours > 0 && hours <= 24, {
    error: "Hours must be greater than zero and no more than 24.",
  });

export const timeEntrySchema = z.object({
  subscriptionId: z.uuid(),
  projectId: z.uuid().nullable(),
  workDate: z.iso.date(),
  hours: timeEntryHoursSchema,
  description: z
    .string()
    .trim()
    .max(2000, { error: "Descriptions must be 2,000 characters or fewer." }),
  billable: z.boolean(),
});

export type TimeEntryField =
  | "subscriptionId"
  | "projectId"
  | "workDate"
  | "hours"
  | "description"
  | "billable";
