"use server";

import { z } from "zod";
import { getWorkspaceUrl } from "@/lib/auth/workspace-url";
import { consumeAuthRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const emailSchema = z.object({
  email: z.email({ error: "Enter a valid email address." }).trim(),
});

export type ForgotPasswordState = {
  errors?: {
    email?: string;
  };
  message?: string;
  success?: boolean;
};

export async function requestPasswordReset(
  _previousState: ForgotPasswordState,
  formData: FormData
): Promise<ForgotPasswordState> {
  const parsed = emailSchema.safeParse({ email: formData.get("email") });

  if (!parsed.success) {
    return {
      errors: { email: parsed.error.issues[0]?.message ?? "Enter a valid email address." },
    };
  }

  const allowed = await consumeAuthRateLimit(
    "password_reset",
    parsed.data.email,
    3,
    60 * 60
  );
  if (!allowed) {
    return {
      message:
        "If an account matches that email address, a password reset link will be sent.",
      success: true,
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
    {
      redirectTo: `${getWorkspaceUrl()}/auth/recovery/callback`,
    }
  );

  if (error) {
    return {
      message:
        "We could not submit the request right now. Please try again later.",
    };
  }

  return {
    message:
      "If an account matches that email address, a password reset link will be sent.",
    success: true,
  };
}
