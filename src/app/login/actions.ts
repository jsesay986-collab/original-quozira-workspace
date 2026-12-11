"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { recordAuditEvent, recordAuthenticationEvent } from "@/lib/auth/audit";
import { getHomePathForRole, isStaffRole } from "@/lib/auth/guards";
import { consumeAuthRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const loginSchema = z.object({
  email: z.email({ error: "Enter a valid email address." }).trim(),
  password: z.string().min(1, { error: "Enter your password." }),
});

export type LoginFormState = {
  errors?: {
    email?: string;
    password?: string;
  };
  message?: string;
};

export async function login(
  _previousState: LoginFormState,
  formData: FormData
): Promise<LoginFormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    const errors: NonNullable<LoginFormState["errors"]> = {};

    for (const issue of parsed.error.issues) {
      const field = issue.path[0];

      if (
        (field === "email" || field === "password") &&
        errors[field] === undefined
      ) {
        errors[field] = issue.message;
      }
    }

    return { errors };
  }

  if (
    !(await consumeAuthRateLimit(
      "login",
      parsed.data.email,
      10,
      15 * 60
    ))
  ) {
    return {
      message: "Too many sign-in attempts. Wait 15 minutes before trying again.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error || !data.user) {
    if (error) {
      console.error("Supabase sign-in failed.", {
        status: error.status,
        code: error.code,
        name: error.name,
      });
      await recordAuditEvent(supabase, {
        actor_id: null,
        action: "auth.login_failed",
        entity_type: "authentication",
        new_data: {
          code: error.code ?? "unknown",
          status: error.status ?? null,
        },
      });
    }

    return {
      message:
        error?.status !== undefined && error.status >= 500
          ? "The sign-in service is temporarily unavailable. Please try again shortly."
          : "Sign-in failed. Check your credentials and confirm your email address is verified.",
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, status")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileError) {
    throw profileError;
  }

  if (!profile || profile.status !== "active") {
    const { error: signOutError } = await supabase.auth.signOut();

    if (signOutError) {
      throw signOutError;
    }

    return {
      message:
        "This account is not enabled for Workspace access. Contact your administrator.",
    };
  }

  if (isStaffRole(profile.role)) {
    const { data: factors, error: factorsError } =
      await supabase.auth.mfa.listFactors();

    if (factorsError) {
      throw factorsError;
    }

    redirect(factors.totp.length > 0 ? "/mfa/verify" : "/mfa/setup");
  }

  if (profile.role === "client") {
    const { data: factors, error: factorsError } =
      await supabase.auth.mfa.listFactors();

    if (factorsError) {
      throw factorsError;
    }

    if (factors.totp.length > 0) {
      redirect("/mfa/verify");
    }
  }

  await recordAuthenticationEvent(supabase, data.user.id, "auth.login");
  redirect(getHomePathForRole(profile.role));
}
