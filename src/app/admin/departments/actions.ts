"use server";

import { revalidatePath } from "next/cache";
import { isDepartmentsEnabled } from "@/lib/departments/availability";
import { requireAdminMfaProfile } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type DepartmentActionState = {
  message?: string;
  success?: boolean;
};

export async function createStarterDepartments(
  _previousState: DepartmentActionState
): Promise<DepartmentActionState> {
  void _previousState;
  if (!isDepartmentsEnabled()) {
    return { message: "Departments are not enabled in this environment." };
  }

  const profile = await requireAdminMfaProfile();
  if (profile.role !== "super_admin") {
    return { message: "Only the Super Administrator can create starter departments." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("create_starter_departments");
  if (error) throw error;

  revalidatePath("/admin/departments");
  const createdCount = typeof data === "number" ? data : 0;
  if (createdCount === 0) {
    return { message: "All starter departments already exist.", success: true };
  }
  return {
    message: `${createdCount} starter departments created.`,
    success: true,
  };
}
