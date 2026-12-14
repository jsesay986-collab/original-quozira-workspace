"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireFinanceAccess } from "@/lib/finance/access";
import { budgetSchema, budgetStatusSchema } from "@/lib/finance/budgets";
import { formString } from "@/lib/finance/validation";

const BUDGETS_PATH = "/finance/budgets";

function returnTo(message: string, kind: "success" | "error"): never {
  const query = new URLSearchParams({ message, kind });
  redirect(`${BUDGETS_PATH}?${query.toString()}`);
}

export async function createBudget(formData: FormData) {
  const { profile, supabase } = await requireFinanceAccess("full");
  const parsed = budgetSchema.safeParse({
    name: formString(formData, "name"),
    budget_year: formString(formData, "budget_year"),
    budget_month: formString(formData, "budget_month"),
    expense_category_id: formString(formData, "expense_category_id"),
    amount: formString(formData, "amount"),
    currency: formString(formData, "currency"),
    notes: formString(formData, "notes"),
  });

  if (!parsed.success) {
    returnTo(
      parsed.error.issues[0]?.message ?? "Invalid budget.",
      "error"
    );
  }

  const { error } = await supabase.from("finance_budgets").insert({
    name: parsed.data.name,
    budget_year: parsed.data.budget_year,
    budget_month: parsed.data.budget_month,
    expense_category_id: parsed.data.expense_category_id,
    amount: Number(parsed.data.amount),
    currency: parsed.data.currency,
    notes: parsed.data.notes,
    created_by: profile.id,
    updated_by: profile.id,
  });

  if (error) returnTo(error.message, "error");

  revalidatePath(BUDGETS_PATH);
  returnTo("Budget created as draft.", "success");
}

export async function updateBudgetStatus(formData: FormData) {
  const { supabase } = await requireFinanceAccess("full");
  const parsed = budgetStatusSchema.safeParse({
    id: formString(formData, "id"),
    status: formString(formData, "status"),
  });

  if (!parsed.success) {
    returnTo("Invalid budget update.", "error");
  }

  const { error } = await supabase
    .from("finance_budgets")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.id);

  if (error) returnTo(error.message, "error");

  revalidatePath(BUDGETS_PATH);
  returnTo(
    parsed.data.status === "approved"
      ? "Budget approved."
      : "Budget closed.",
    "success"
  );
}
