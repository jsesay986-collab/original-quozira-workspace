"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireStaffProfile } from "@/lib/auth/guards";
import { canManageHr } from "@/lib/hr/lifecycle";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const CONTRACT_PATH = "/admin/hr/contracts";
const contractTypes = [
  "Internship / stage",
  "Permanent / CDI",
  "Fixed-term / CDD",
  "Probation / trial",
  "Consultancy / service",
  "Part-time",
  "Temporary / casual",
] as const;

export async function createStageContract(formData: FormData) {
  const profile = await requireStaffProfile();
  if (!canManageHr(profile.role)) redirect(`${CONTRACT_PATH}?kind=error&message=${encodeURIComponent("Only HR and managers can create contracts.")}`);
  const supabase = await createSupabaseServerClient();
  const text = (name: string) => String(formData.get(name) ?? "").trim();
  const number = text("contract_number");
  const contractType = text("contract_type");
  const employeeName = text("employee_name");
  const position = text("position");
  const startDate = text("start_date");
  const endDate = text("end_date");
  const managerId = text("manager_id");
  if (!number || !contractTypes.includes(contractType as (typeof contractTypes)[number]) || !employeeName || !position || !startDate || !endDate) {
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
    article_1_fr: text("article_1_fr"),
    article_1_en: text("article_1_en"),
    article_2_fr: text("article_2_fr"),
    article_2_en: text("article_2_en"),
    article_3_fr: text("article_3_fr"),
    article_3_en: text("article_3_en"),
    article_4_fr: text("article_4_fr"),
    article_4_en: text("article_4_en"),
    article_5_fr: text("article_5_fr"),
    article_5_en: text("article_5_en"),
    article_6_fr: text("article_6_fr"),
    article_6_en: text("article_6_en"),
    article_7_fr: text("article_7_fr"),
    article_7_en: text("article_7_en"),
    article_8_fr: text("article_8_fr"),
    article_8_en: text("article_8_en"),
    article_9_fr: text("article_9_fr"),
    article_9_en: text("article_9_en"),
    article_10_fr: text("article_10_fr"),
    article_10_en: text("article_10_en"),
    article_11_fr: text("article_11_fr"),
    article_11_en: text("article_11_en"),
    article_12_fr: text("article_12_fr"),
    article_12_en: text("article_12_en"),
  };

  const { error } = await supabase.from("hr_stage_contracts").insert({
    contract_number: number,
    contract_type: contractType as (typeof contractTypes)[number],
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
