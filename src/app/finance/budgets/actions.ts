"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireFinanceAccess } from "@/lib/finance/access";
import {
  budgetDetailsSchema,
  budgetSchema,
  budgetStatusSchema,
} from "@/lib/finance/budgets";
import { formString } from "@/lib/finance/validation";

const BUDGETS_PATH = "/finance/budgets";

function returnTo(message: string, kind: "success" | "error"): never {
  const query = new URLSearchParams({ message, kind });
  redirect(`${BUDGETS_PATH}?${query.toString()}`);
}

function returnToBudget(
  id: string,
  message: string,
  kind: "success" | "error",
): never {
  const query = new URLSearchParams({ message, kind });
  redirect(`${BUDGETS_PATH}/${id}?${query.toString()}`);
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

  const { data: existingBudget, error: existingBudgetError } = await supabase
    .from("finance_budgets")
    .select("status")
    .eq("id", parsed.data.id)
    .maybeSingle();

  if (existingBudgetError) throw existingBudgetError;
  if (!existingBudget) returnToBudget(parsed.data.id, "Budget not found.", "error");

  const validTransition =
    (existingBudget.status === "draft" && parsed.data.status === "approved") ||
    (existingBudget.status === "approved" && parsed.data.status === "closed") ||
    (existingBudget.status === "closed" && parsed.data.status === "approved");

  if (!validTransition) {
    returnToBudget(
      parsed.data.id,
      "This budget status change is not allowed.",
      "error",
    );
  }

  const { data: updatedBudget, error } = await supabase
    .from("finance_budgets")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.id)
    .eq("status", existingBudget.status)
    .select("id")
    .maybeSingle();

  if (error) returnToBudget(parsed.data.id, error.message, "error");
  if (!updatedBudget) {
    returnToBudget(
      parsed.data.id,
      "Budget changed before this update. Reload and try again.",
      "error",
    );
  }

  revalidatePath(BUDGETS_PATH);
  revalidatePath(`${BUDGETS_PATH}/${parsed.data.id}`);
  returnToBudget(
    parsed.data.id,
    parsed.data.status === "approved"
      ? existingBudget.status === "closed"
        ? "Budget reopened."
        : "Budget approved."
      : "Budget closed.",
    "success",
  );
}

export async function updateBudgetDetails(formData: FormData) {
  const { supabase } = await requireFinanceAccess("full");
  const parsed = budgetDetailsSchema.safeParse({
    id: formString(formData, "id"),
    name: formString(formData, "name"),
    amount: formString(formData, "amount"),
    notes: formString(formData, "notes"),
  });

  if (!parsed.success) {
    returnTo(parsed.error.issues[0]?.message ?? "Invalid budget update.", "error");
  }

  const { data, error } = await supabase
    .from("finance_budgets")
    .update({
      name: parsed.data.name,
      amount: Number(parsed.data.amount),
      notes: parsed.data.notes,
    })
    .eq("id", parsed.data.id)
    .select("id")
    .maybeSingle();

  if (error) returnToBudget(parsed.data.id, error.message, "error");
  if (!data) {
    returnToBudget(
      parsed.data.id,
      "Budget not found or could not be updated.",
      "error",
    );
  }

  revalidatePath(BUDGETS_PATH);
  revalidatePath(`${BUDGETS_PATH}/${parsed.data.id}`);
  returnToBudget(parsed.data.id, "Budget details updated.", "success");
}
