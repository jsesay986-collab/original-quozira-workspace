"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { recordAuditEvent, recordAuthenticationEvent } from "@/lib/auth/audit";
import { getHomePathForRole, isStaffRole } from "@/lib/auth/guards";
import { consumeAuthRateLimit } from "@/lib/auth/rate-limit";
import { registerMobileAuthSession } from "@/lib/mobile/auth-session";
import type { AppRole, ProfileStatus } from "@/lib/supabase/database.types";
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

const unavailableMessage =
  "Sign-in is temporarily unavailable. Please try again shortly.";

function logLoginFailure(stage: string, error: unknown, guidance: string) {
  const details: { name?: string; code?: string } = {};
  if (typeof error === "object" && error !== null) {
    if ("name" in error && typeof error.name === "string") {
      details.name = error.name;
    }
    if ("code" in error && typeof error.code === "string") {
      details.code = error.code;
    }
  }

  console.error(`Login ${stage} failed. ${guidance}`, details);
}

async function signOutAfterLoginFailure(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  stage: string
) {
  try {
    const { error } = await supabase.auth.signOut();
    if (error) {
      logLoginFailure(
        `${stage} sign-out`,
        error,
        "The session could not be cleared."
      );
    }
  } catch (error) {
    logLoginFailure(
      `${stage} sign-out`,
      error,
      "The session could not be cleared."
    );
  }
}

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

  let allowed: boolean;
  try {
    allowed = await consumeAuthRateLimit(
      "login",
      parsed.data.email,
      10,
      15 * 60
    );
  } catch (error) {
    logLoginFailure(
      "rate-limit check",
      error,
      "Verify AUTH_RATE_LIMIT_SECRET, SUPABASE_URL, SUPABASE_SECRET_KEY, and the consume_auth_action_rate_limit migration."
    );
    return { message: unavailableMessage };
  }

  if (!allowed) {
    return {
      message: "Too many sign-in attempts. Wait 15 minutes before trying again.",
    };
  }

  let supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
  try {
    supabase = await createSupabaseServerClient();
  } catch (error) {
    logLoginFailure(
      "Supabase client setup",
      error,
      "Verify SUPABASE_URL or NEXT_PUBLIC_SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY."
    );
    return { message: unavailableMessage };
  }

  let signInResult: Awaited<
    ReturnType<typeof supabase.auth.signInWithPassword>
  >;
  try {
    signInResult = await supabase.auth.signInWithPassword(parsed.data);
  } catch (cause) {
    logLoginFailure(
      "Supabase sign-in request",
      cause,
      "Check Supabase service health."
    );
    return { message: unavailableMessage };
  }
  const { data, error } = signInResult;

  if (error || !data.user) {
    if (error) {
      logLoginFailure(
        "Supabase sign-in request",
        error,
        "Check Supabase service health."
      );
      try {
        await recordAuditEvent(supabase, {
          actor_id: null,
          action: "auth.login_failed",
          entity_type: "authentication",
          new_data: {
            code: error.code ?? "unknown",
            status: error.status ?? null,
          },
        });
      } catch (auditError) {
        logLoginFailure(
          "failed-login audit recording",
          auditError,
          "Check the audit_logs table and service-role configuration."
        );
      }
    }

    return {
      message:
        error?.status !== undefined && error.status >= 500
          ? unavailableMessage
          : "Sign-in failed. Check your credentials and confirm your email address is verified.",
    };
  }

  const profileQuery = supabase
    .from("profiles")
    .select("role, status")
    .eq("id", data.user.id);
  let profile: { role: AppRole; status: ProfileStatus } | null;
  try {
    const { data: profileData, error: profileError } =
      await profileQuery.maybeSingle();
    if (profileError) {
      logLoginFailure(
        "profile lookup",
        profileError,
        "Check the profiles table and Supabase service health."
      );
      await signOutAfterLoginFailure(supabase, "profile lookup");
      return { message: unavailableMessage };
    }
    profile = profileData;
  } catch (error) {
    logLoginFailure(
      "profile lookup",
      error,
      "Check the profiles table and Supabase service health."
    );
    await signOutAfterLoginFailure(supabase, "profile lookup");
    return { message: unavailableMessage };
  }

  if (!profile || profile.status !== "active") {
    await signOutAfterLoginFailure(supabase, "inactive account");

    return {
      message:
        "This account is not enabled for Workspace access. Contact your administrator.",
    };
  }

  try {
    await registerMobileAuthSession(supabase);
  } catch (error) {
    logLoginFailure(
      "mobile session registration",
      error,
      "Apply the mobile auth sessions migration and check Supabase service health."
    );
    await signOutAfterLoginFailure(supabase, "mobile session registration");
    return { message: unavailableMessage };
  }

  if (isStaffRole(profile.role)) {
    let factorsResult: Awaited<
      ReturnType<typeof supabase.auth.mfa.listFactors>
    >;
    try {
      factorsResult = await supabase.auth.mfa.listFactors();
    } catch (error) {
      logLoginFailure(
        "MFA factor lookup",
        error,
        "Check Supabase MFA service health."
      );
      await signOutAfterLoginFailure(supabase, "MFA factor lookup");
      return { message: unavailableMessage };
    }
    const { data: factors, error: factorsError } = factorsResult;

    if (factorsError) {
      logLoginFailure(
        "MFA factor lookup",
        factorsError,
        "Check Supabase MFA service health."
      );
      await signOutAfterLoginFailure(supabase, "MFA factor lookup");
      return { message: unavailableMessage };
    }

    redirect(factors.totp.length > 0 ? "/mfa/verify" : "/mfa/setup");
  }

  if (profile.role === "client") {
    let factorsResult: Awaited<
      ReturnType<typeof supabase.auth.mfa.listFactors>
    >;
    try {
      factorsResult = await supabase.auth.mfa.listFactors();
    } catch (error) {
      logLoginFailure(
        "MFA factor lookup",
        error,
        "Check Supabase MFA service health."
      );
      await signOutAfterLoginFailure(supabase, "MFA factor lookup");
      return { message: unavailableMessage };
    }
    const { data: factors, error: factorsError } = factorsResult;

    if (factorsError) {
      logLoginFailure(
        "MFA factor lookup",
        factorsError,
        "Check Supabase MFA service health."
      );
      await signOutAfterLoginFailure(supabase, "MFA factor lookup");
      return { message: unavailableMessage };
    }

    if (factors.totp.length > 0) {
      redirect("/mfa/verify");
    }
  }

  try {
    await recordAuthenticationEvent(supabase, data.user.id, "auth.login");
  } catch (auditError) {
    logLoginFailure(
      "successful-login audit recording",
      auditError,
      "Check the audit_logs table and service-role configuration."
    );
    return { message: unavailableMessage };
  }
  redirect(getHomePathForRole(profile.role));
}
