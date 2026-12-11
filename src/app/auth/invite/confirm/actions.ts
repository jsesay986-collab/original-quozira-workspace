"use server";

import { redirect } from "next/navigation";
import { passwordConfirmationSchema } from "@/lib/auth/password-schema";
import { recordAuthenticationEvent } from "@/lib/auth/audit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseAuthFlowClient } from "@/lib/supabase/auth-flow";

export type InviteTokenType = "invite" | "magiclink";

export type AcceptInviteState = {
  errors?: {
    password?: string;
    confirmPassword?: string;
  };
  message?: string;
};

const INVITABLE_PROFILE_ROLES: ReadonlySet<string> = new Set([
  "admin",
  "manager",
  "employee",
  "accountant",
  "client",
]);

export async function acceptInviteFromToken(
  _previousState: AcceptInviteState,
  formData: FormData
): Promise<AcceptInviteState> {
  const parsedPassword = passwordConfirmationSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsedPassword.success) {
    const errors: NonNullable<AcceptInviteState["errors"]> = {};

    for (const issue of parsedPassword.error.issues) {
      const field = issue.path[0];

      if (
        (field === "password" || field === "confirmPassword") &&
        errors[field] === undefined
      ) {
        errors[field] = issue.message;
      }
    }

    return { errors };
  }

  const tokenHash = formData.get("tokenHash");
  const tokenType = formData.get("tokenType");

  if (
    typeof tokenHash !== "string" ||
    tokenHash.length === 0 ||
    tokenHash.length > 4096 ||
    (tokenType !== "invite" && tokenType !== "magiclink")
  ) {
    return {
      message:
        "This invitation link is invalid or expired. Ask your administrator to resend it.",
    };
  }

  const authClient = createSupabaseAuthFlowClient();
  const { data: verified, error: verifyError } =
    await authClient.auth.verifyOtp({
      token_hash: tokenHash,
      type: tokenType,
    });

  if (
    verifyError ||
    !verified.user?.email ||
    !verified.user.email_confirmed_at
  ) {
    return {
      message:
        "This invitation link is invalid or expired. Ask your administrator to resend it.",
    };
  }

  const adminClient = createSupabaseAdminClient();
  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("id, email, role, status")
    .eq("id", verified.user.id)
    .maybeSingle();

  if (profileError) {
    throw profileError;
  }

  if (
    !profile ||
    !INVITABLE_PROFILE_ROLES.has(profile.role) ||
    profile.status !== "invited" ||
    profile.email.toLowerCase() !== verified.user.email.toLowerCase()
  ) {
    return {
      message:
        "This invitation is no longer available. Contact your Workspace administrator.",
    };
  }

  const { error: passwordError } = await authClient.auth.updateUser({
    password: parsedPassword.data.password,
  });

  if (passwordError) {
    return {
      message:
        "The password could not be set. Ask your administrator to resend the invitation link.",
    };
  }

  const { data: activatedProfile, error: activationError } = await adminClient
    .from("profiles")
    .update({ status: "active" })
    .eq("id", verified.user.id)
    .eq("email", profile.email)
    .eq("role", profile.role)
    .eq("status", "invited")
    .select("id")
    .maybeSingle();

  if (activationError) {
    console.error("Invite profile activation failed", {
      code: activationError.code,
    });
    return {
      message:
        "Your password was set, but the invitation could not be activated. Your account remains unavailable. Contact your administrator.",
    };
  }

  if (!activatedProfile) {
    return {
      message:
        "This invitation is no longer available. Your account remains unavailable. Contact your administrator.",
    };
  }

  await recordAuthenticationEvent(
    authClient,
    verified.user.id,
    "auth.invite_accepted"
  );

  redirect("/login?invitation=accepted");
}
