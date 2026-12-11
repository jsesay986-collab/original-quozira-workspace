import "server-only";

import { z } from "zod";

const timezoneSchema = z
  .string()
  .trim()
  .min(1, "Choose a time zone.")
  .max(100, "Time zone must be 100 characters or fewer.")
  .refine((value) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "Choose a valid time zone, such as Europe/London.");

export const profileUpdateSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, "Enter your full name.")
    .max(120, "Full name must be 120 characters or fewer."),
  phone: z
    .string()
    .trim()
    .max(50, "Phone must be 50 characters or fewer.")
    .transform((value) => value || null),
  bio: z
    .string()
    .trim()
    .max(500, "Bio must be 500 characters or fewer.")
    .transform((value) => value || null),
  timezone: timezoneSchema,
});

export const positionUpdateSchema = z.object({
  profileId: z.uuid(),
  position: z
    .string()
    .trim()
    .max(120, "Position must be 120 characters or fewer.")
    .transform((value) => value || null),
});

export const contactVisibilitySchema = z.object({
  profileId: z.uuid(),
  showEmail: z.enum(["on", "off"]).transform((value) => value === "on"),
  showPhone: z.enum(["on", "off"]).transform((value) => value === "on"),
});

export const staffInvitationSchema = z.object({
  email: z.email().trim().max(254).transform((value) => value.toLowerCase()),
  fullName: z
    .string()
    .trim()
    .min(1, "Enter the invited person's full name.")
    .max(120, "Full name must be 120 characters or fewer."),
  role: z.enum(["admin", "manager", "employee", "accountant"]),
  position: z
    .string()
    .trim()
    .max(120, "Position must be 120 characters or fewer.")
    .transform((value) => value || null),
  clientIds: z.array(z.uuid()).max(50, "Select no more than 50 clients."),
});

export type ProfileUpdateInput = z.output<typeof profileUpdateSchema>;
export type StaffInvitationRole = z.output<typeof staffInvitationSchema>["role"];
