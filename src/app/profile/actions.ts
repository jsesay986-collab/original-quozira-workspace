"use server";

import { revalidatePath } from "next/cache";
import { requireActiveProfile } from "@/lib/auth/guards";
import { areProfileFeaturesEnabled } from "@/lib/profiles/availability";
import { profileUpdateSchema } from "@/lib/profiles/validation";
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
