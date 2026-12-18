"use server";

import { revalidatePath } from "next/cache";
import { getWorkspaceUrl } from "@/lib/auth/workspace-url";
import {
  requireActiveProfile,
  requireAuthenticatedUser,
  requireRole,
} from "@/lib/auth/guards";
import { areProfileFeaturesEnabled } from "@/lib/profiles/availability";
import {
  profileUpdateSchema,
  signInEmailChangeSchema,
} from "@/lib/profiles/validation";
import type { AppRole } from "@/lib/supabase/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ProfileActionState = {
  errors?: {
    fullName?: string;
    phone?: string;
    bio?: string;
    timezone?: string;
  };
  message?: string;
  success?: boolean;
};

export type SignInEmailChangeState = {
  errors?: {
    email?: string;
  };
  message?: string;
  success?: boolean;
};

const emailChangeRoles = [
  "super_admin",
  "admin",
  "manager",
  "employee",
  "accountant",
  "client",
] as const satisfies readonly AppRole[];

export async function requestSignInEmailChange(
  _previousState: SignInEmailChangeState,
  formData: FormData
): Promise<SignInEmailChangeState> {
  await requireRole(emailChangeRoles);

  const parsed = signInEmailChangeSchema.safeParse(formData.get("email"));
  if (!parsed.success) {
    return { errors: { email: parsed.error.issues[0]?.message } };
  }

  const { supabase, user } = await requireAuthenticatedUser();
  if (!user.email) {
    return {
      message: "This account does not have a sign-in email that can be changed.",
    };
  }

  if (user.email.toLowerCase() === parsed.data) {
    return {
      errors: { email: "Enter an address different from your current email." },
    };
  }

  const { data, error } = await supabase.auth.updateUser(
    { email: parsed.data },
    { emailRedirectTo: getWorkspaceUrl() }
  );

  if (error) {
    console.error("Sign-in email change request failed", {
      code: error.code,
    });
    return {
      message:
        "The email change could not be started. The address may already be in use, or the request may be rate-limited. Please try again later.",
    };
  }

  revalidatePath("/profile");
  revalidatePath("/admin");
  revalidatePath("/finance");
  revalidatePath("/portal");

  const emailChanged = data.user?.email?.toLowerCase() === parsed.data;
  return {
    message: emailChanged
      ? "Your sign-in email was updated. Use the new address next time you sign in."
      : "Confirmation instructions were sent. Complete the email verification before signing in with the new address.",
    success: true,
  };
}

export async function updateMyProfile(
  _previousState: ProfileActionState,
  formData: FormData
): Promise<ProfileActionState> {
  await requireActiveProfile();

  if (!areProfileFeaturesEnabled()) {
    return {
      message: "Profile editing is unavailable until its reviewed database changes are enabled.",
    };
  }

  const parsed = profileUpdateSchema.safeParse({
    fullName: formData.get("fullName"),
    phone: formData.get("phone"),
    bio: formData.get("bio"),
    timezone: formData.get("timezone"),
  });

  if (!parsed.success) {
    const errors: NonNullable<ProfileActionState["errors"]> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (
        (field === "fullName" ||
          field === "phone" ||
          field === "bio" ||
          field === "timezone") &&
        errors[field] === undefined
      ) {
        errors[field] = issue.message;
      }
    }
    return { errors };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("update_my_profile", {
    new_full_name: parsed.data.fullName,
    new_phone: parsed.data.phone,
    new_bio: parsed.data.bio,
    new_timezone: parsed.data.timezone,
  });

  if (error) {
    throw error;
  }

  revalidatePath("/profile");
  revalidatePath("/portal/account");
  revalidatePath("/admin");
  revalidatePath("/finance");
  return { message: "Profile details saved.", success: true };
}
