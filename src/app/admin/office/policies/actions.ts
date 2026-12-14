"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaffProfile } from "@/lib/auth/guards";
import { isOfficeAdminEnabled } from "@/lib/office/availability";
import {
  canManageOffice,
  policyAcknowledgeSchema,
  policySchema,
  policyStatusUpdateSchema,
} from "@/lib/office/admin";
import { formString } from "@/lib/finance/validation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const POLICIES_PATH = "/admin/office/policies";

function returnTo(message: string, kind: "success" | "error"): never {
  const query = new URLSearchParams({ message, kind });
  redirect(`${POLICIES_PATH}?${query.toString()}`);
}

async function requirePolicyAccess(requireManager = false) {
  if (!isOfficeAdminEnabled()) {
    returnTo(
      "Office admin features are disabled until their database migration is applied and verified.",
      "error"
    );
  }
  const profile = await requireStaffProfile();
  if (requireManager && !canManageOffice(profile.role)) {
    returnTo("Only managers and admins can perform this action.", "error");
  }
  const supabase = await createSupabaseServerClient();
  return { profile, supabase };
}

export async function createPolicy(formData: FormData) {
  const { profile, supabase } = await requirePolicyAccess(true);
  const parsed = policySchema.safeParse({
    title: formString(formData, "title"),
    category: formString(formData, "category") || "general",
    body: formString(formData, "body"),
    effective_date: formString(formData, "effective_date"),
    status: formString(formData, "status") || "published",
    version: formString(formData, "version"),
  });

  if (!parsed.success) {
    returnTo(
      parsed.error.issues[0]?.message ?? "Invalid policy.",
      "error"
    );
  }

  const { error } = await supabase.from("office_policies").insert({
    title: parsed.data.title,
    category: parsed.data.category,
    body: parsed.data.body,
    effective_date:
      parsed.data.effective_date ?? new Date().toISOString().slice(0, 10),
    status: parsed.data.status,
    version: parsed.data.version ?? 1,
    created_by: profile.id,
    updated_by: profile.id,
  });

  if (error) returnTo(error.message, "error");

  revalidatePath(POLICIES_PATH);
  returnTo("Policy saved.", "success");
}

export async function updatePolicyStatus(formData: FormData) {
  const { supabase } = await requirePolicyAccess(true);
  const parsed = policyStatusUpdateSchema.safeParse({
    id: formString(formData, "id"),
    status: formString(formData, "status"),
  });

  if (!parsed.success) {
    returnTo("Invalid policy update.", "error");
  }

  const { error } = await supabase
    .from("office_policies")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.id);

  if (error) returnTo(error.message, "error");

  revalidatePath(POLICIES_PATH);
  returnTo(
    parsed.data.status === "published"
      ? "Policy published."
      : parsed.data.status === "archived"
        ? "Policy archived."
        : "Policy moved back to draft.",
    "success"
  );
}

export async function acknowledgePolicy(formData: FormData) {
  const { profile, supabase } = await requirePolicyAccess();
  const parsed = policyAcknowledgeSchema.safeParse({
    policy_id: formString(formData, "policy_id"),
    policy_version: formString(formData, "policy_version"),
  });

  if (!parsed.success) {
    returnTo("Invalid acknowledgement.", "error");
  }

  const { error } = await supabase
    .from("office_policy_acknowledgements")
    .insert({
      policy_id: parsed.data.policy_id,
      profile_id: profile.id,
      policy_version: parsed.data.policy_version,
    });

  if (error) returnTo(error.message, "error");

  revalidatePath(POLICIES_PATH);
  returnTo("Policy acknowledged.", "success");
}
