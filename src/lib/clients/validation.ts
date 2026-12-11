import "server-only";

import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null);

const emailAddress = z
  .string()
  .trim()
  .max(254)
  .refine(
    (value) => value === "" || z.email().safeParse(value).success,
    "Enter a valid email address or leave this field empty."
  )
  .transform((value) => (value ? value.toLowerCase() : null));

export const clientCompanySchema = z.object({
  companyName: z.string().trim().min(1).max(200),
  legalName: optionalText(200),
  billingEmail: emailAddress,
  billingAddress: optionalText(1000),
  country: optionalText(100),
  industry: optionalText(120),
  status: z.enum(["lead", "active", "paused", "ended"]),
});

export const clientInvitationSchema = z.object({
  clientId: z.uuid(),
  email: z.email().trim().max(254).transform((value) => value.toLowerCase()),
  fullName: z
    .string()
    .trim()
    .min(1, "Enter the invited person's full name.")
    .max(120, "Full name must be 120 characters or fewer."),
  role: z.literal("client"),
  position: z
    .string()
    .trim()
    .max(120, "Position must be 120 characters or fewer.")
    .transform((value) => value || null),
});

export const clientUserActionSchema = z.object({
  clientId: z.uuid(),
  userId: z.uuid(),
});

export const clientProfileSchema = z.object({
  fullName: optionalText(120),
  phone: optionalText(40),
  timezone: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .refine((value) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: value });
        return true;
      } catch {
        return false;
      }
    }, "Choose a valid timezone, such as Europe/London or America/New_York."),
});
