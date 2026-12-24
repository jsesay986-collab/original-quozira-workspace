"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireStaffProfile } from "@/lib/auth/guards";
import { canManageHr } from "@/lib/hr/lifecycle";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const CONTRACT_PATH = "/admin/hr/contracts";

export async function createStageContract(formData: FormData) {
  const profile = await requireStaffProfile();
  if (!canManageHr(profile.role)) redirect(`${CONTRACT_PATH}?kind=error&message=${encodeURIComponent("Only HR and managers can create contracts.")}`);
  const supabase = await createSupabaseServerClient();
  const text = (name: string) => String(formData.get(name) ?? "").trim();
  const number = text("contract_number");
  const employeeName = text("employee_name");
  const position = text("position");
  const startDate = text("start_date");
  const endDate = text("end_date");
  const managerId = text("manager_id");
  if (!number || !employeeName || !position || !startDate || !endDate) {
    redirect(`${CONTRACT_PATH}?kind=error&message=${encodeURIComponent("Complete all required contract fields.")}`);
  }

  const fields = {
    sex: text("sex"),
    first_name: text("first_name"),
    birth_date: text("birth_date"),
    birth_place: text("birth_place"),
    marital_status: text("marital_status"),
    nationality: text("nationality"),
    id_number: text("id_number"),
    nationality_detail: text("nationality_detail"),
    address: text("address"),
    residence: text("residence"),
    education_level: text("education_level"),
    institution: text("institution"),
  };

  const { error } = await supabase.from("hr_stage_contracts").insert({
    contract_number: number,
    contract_type: "internship",
    employee_name: employeeName,
    position,
    manager_id: managerId || null,
    start_date: startDate,
    end_date: endDate,
    monthly_allowance: text("monthly_allowance") ? Number(text("monthly_allowance")) : null,
    currency: text("currency") || "XOF",
    fields,
    status: "draft",
    created_by: profile.id,
  });
  if (error) {
    redirect(`${CONTRACT_PATH}?kind=error&message=${encodeURIComponent(error.message)}`);
  }
  revalidatePath(CONTRACT_PATH);
  redirect(`${CONTRACT_PATH}?kind=success&message=${encodeURIComponent("Stage contract created.")}`);
}
