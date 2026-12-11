import { z } from "zod";

export const newPasswordSchema = z
  .string()
  .min(12, { error: "Use at least 12 characters." })
  .max(72, { error: "Use no more than 72 characters." });

export const passwordConfirmationSchema = z
  .object({
    password: newPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: "The passwords do not match.",
    path: ["confirmPassword"],
  });
