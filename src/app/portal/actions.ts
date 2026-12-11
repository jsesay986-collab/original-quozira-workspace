"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/auth/audit";
import { requireClientProfile } from "@/lib/auth/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const profileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, { error: "Enter your name." })
    .max(120, { error: "Your name must be 120 characters or fewer." }),
  phone: z
    .string()
    .trim()
    .max(32, { error: "Phone number must be 32 characters or fewer." })
    .transform((value) => value || null),
});

export type PortalProfileActionState = {
  errors?: {
    fullName?: string;
    phone?: string;
  };
  message?: string;
  success?: boolean;
};

export async function updatePortalProfile(
  _previousState: PortalProfileActionState,
  formData: FormData
): Promise<PortalProfileActionState> {
  const profile = await requireClientProfile();
  const parsed = profileSchema.safeParse({
    fullName: formData.get("fullName"),
    phone: formData.get("phone"),
  });

  if (!parsed.success) {
    const errors: NonNullable<PortalProfileActionState["errors"]> = {};

    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (
        (field === "fullName" || field === "phone") &&
        errors[field] === undefined
      ) {
        errors[field] = issue.message;
      }
    }

    return { errors };
  }

  const supabase = await createSupabaseServerClient();
  const { data: existingProfile, error: lookupError } = await supabase
    .from("profiles")
    .select("full_name, phone")
    .eq("id", profile.id)
    .maybeSingle();

  if (lookupError) {
    throw lookupError;
  }

  if (!existingProfile) {
    return { message: "Your account could not be loaded. Please try again." };
  }

  const { data: updatedProfile, error: updateError } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      phone: parsed.data.phone,
    })
    .eq("id", profile.id)
    .select("id, full_name, phone")
    .maybeSingle();

  if (updateError) {
    throw updateError;
  }

  if (!updatedProfile) {
    return { message: "Your account could not be updated. Please retry." };
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: profile.id,
      action: "client.account_updated",
      entity_type: "profile",
      entity_id: profile.id,
      old_data: existingProfile,
      new_data: {
        full_name: updatedProfile.full_name,
        phone: updatedProfile.phone,
      },
    },
    createSupabaseAdminClient()
  );

  revalidatePath("/portal");
  revalidatePath("/portal/account");
  return { message: "Account details saved.", success: true };
}

export async function signOutPortalUser() {
  await requireClientProfile();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut();

  if (error) {
    throw error;
  }

  redirect("/login");
}
