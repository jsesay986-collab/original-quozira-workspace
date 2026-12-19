"use server";

import { redirect } from "next/navigation";
import { recordAuthenticationEvent } from "@/lib/auth/audit";
import { requireAuthenticatedUser } from "@/lib/auth/guards";
import { passwordConfirmationSchema } from "@/lib/auth/password-schema";

export type ResetPasswordState = {
  errors?: {
    password?: string;
    confirmPassword?: string;
  };
  message?: string;
};

export async function resetPassword(
  _previousState: ResetPasswordState,
  formData: FormData
): Promise<ResetPasswordState> {
  const parsed = passwordConfirmationSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    const errors: NonNullable<ResetPasswordState["errors"]> = {};

    for (const issue of parsed.error.issues) {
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

  const { supabase, user } = await requireAuthenticatedUser({
    allowUnregisteredMobileSession: true,
  });
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, email, role, status")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    throw profileError;
  }

  if (!profile || profile.status === "suspended") {
    return {
      message:
        "This account cannot be updated through this link. Contact your administrator.",
    };
  }

  const completingClientInvitation =
    profile.role === "client" && profile.status === "invited";

  if (completingClientInvitation) {
    if (!user.email_confirmed_at) {
      return {
        message:
          "Verify the invited email address and open the original invitation link to finish account setup. Ask your administrator to resend it if it has expired. No password was changed.",
      };
    }

    if (
      !user.email ||
      profile.email.toLowerCase() !== user.email.toLowerCase()
    ) {
      return {
        message:
          "This reset link does not match the invited account. Open the invitation using the invited email address or contact your administrator. No password was changed.",
      };
    }

    return {
      message:
        "This account is still awaiting invitation acceptance. Open the original invitation link to set your password; a password-reset link cannot activate the account.",
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return {
      message:
        "The password could not be updated. The reset link may have expired; request a new one and try again.",
    };
  }

  await recordAuthenticationEvent(supabase, user.id, "auth.password_reset");

  const { error: signOutError } = await supabase.auth.signOut({
    scope: "global",
  });

  if (signOutError) {
    throw signOutError;
  }

  redirect("/password-reset-complete");
}
