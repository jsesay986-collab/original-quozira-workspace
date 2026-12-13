"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireFinanceAccess } from "@/lib/finance/access";
import { isFinanceSoftDeleteEnabled } from "@/lib/finance/availability";
import {
  categorySchema,
  categoryUpdateSchema,
  expenseSchema,
  expenseUpdateSchema,
  formString,
  paymentSchema,
  paymentUpdateSchema,
  voidRecordSchema,
} from "@/lib/finance/validation";

function returnTo(
  path: string,
  message: string,
  kind: "success" | "error"
): never {
  const query = new URLSearchParams({ message, kind });
  redirect(`${path}?${query.toString()}`);
}

async function requireFinanceSoftDeleteAccess(path: string) {
  const { profile, supabase } = await requireFinanceAccess("full");

  if (!isFinanceSoftDeleteEnabled()) {
    returnTo(
      path,
      "Finance soft-delete is disabled until its database migration is applied and verified.",
      "error"
    );
  }

  if (profile.role !== "super_admin") {
    returnTo(
      path,
      "Only the Super Administrator can delete or restore finance records.",
      "error"
    );
  }

  return { supabase };
}

function paymentValues(formData: FormData) {
  return {
    received_on: formString(formData, "received_on"),
    client_id: formString(formData, "client_id"),
    amount: formString(formData, "amount"),
    currency: formString(formData, "currency") || "USD",
    method: formString(formData, "method"),
    reference: formString(formData, "reference"),
    note: formString(formData, "note"),
    invoice_reference: formString(formData, "invoice_reference"),
  };
}

function expenseValues(formData: FormData) {
  return {
    expense_date: formString(formData, "expense_date"),
    amount: formString(formData, "amount"),
    currency: formString(formData, "currency") || "USD",
    category_id: formString(formData, "category_id"),
    payee: formString(formData, "payee"),
    paid_by: formString(formData, "paid_by"),
    note: formString(formData, "note"),
    client_id: formString(formData, "client_id"),
  };
}

export async function createPayment(formData: FormData) {
  const { supabase } = await requireFinanceAccess("full");
  const parsed = paymentSchema.safeParse(paymentValues(formData));

  if (!parsed.success) {
    returnTo("/finance/payments", "Check the payment fields and try again.", "error");
  }

  const { error } = await supabase.from("payments_received").insert(parsed.data);

  if (error) {
    console.error("Payment insert failed", { code: error.code });
    returnTo("/finance/payments", "The payment could not be saved.", "error");
  }

  revalidatePath("/finance");
  revalidatePath("/finance/payments");
  returnTo("/finance/payments", "Payment recorded.", "success");
}

export async function updatePayment(formData: FormData) {
  const { supabase } = await requireFinanceAccess("full");
  const parsed = paymentUpdateSchema.safeParse({
    ...paymentValues(formData),
    id: formString(formData, "id"),
  });

  if (!parsed.success) {
    returnTo("/finance/payments", "Check the payment fields and try again.", "error");
  }

  const { id, ...values } = parsed.data;
  const { data, error } = await supabase
    .from("payments_received")
    .update(values)
    .eq("id", id)
    .eq("status", "active")
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Payment update failed", { code: error.code });
    returnTo("/finance/payments", "The payment could not be updated.", "error");
  }

  if (!data) {
    returnTo(
      "/finance/payments",
      "No active payment was changed; it may already be voided.",
      "error"
    );
  }

  revalidatePath("/finance");
  revalidatePath("/finance/payments");
  returnTo("/finance/payments", "Payment updated.", "success");
}

export async function voidPayment(formData: FormData) {
  const { supabase } = await requireFinanceAccess("full");
  const parsed = voidRecordSchema.safeParse({
    id: formString(formData, "id"),
    reason: formString(formData, "reason"),
  });

  if (!parsed.success) {
    returnTo("/finance/payments", "Enter a reason to void the payment.", "error");
  }

  const { data, error } = await supabase
    .from("payments_received")
    .update({ status: "void", void_reason: parsed.data.reason })
    .eq("id", parsed.data.id)
    .eq("status", "active")
    .select("id")
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    returnTo(
      "/finance/payments",
      "No active payment was voided; check its current status.",
      "error"
    );
  }

  revalidatePath("/finance");
  revalidatePath("/finance/payments");
  returnTo("/finance/payments", "Payment voided; its history is retained.", "success");
}

export async function createExpense(formData: FormData) {
  const { supabase } = await requireFinanceAccess("full");
  const parsed = expenseSchema.safeParse(expenseValues(formData));

  if (!parsed.success) {
    returnTo("/finance/expenses", "Check the expense fields and try again.", "error");
  }

  const { error } = await supabase.from("expenses").insert(parsed.data);

  if (error) {
    throw error;
  }

  revalidatePath("/finance");
  revalidatePath("/finance/expenses");
  returnTo("/finance/expenses", "Expense recorded.", "success");
}

export async function updateExpense(formData: FormData) {
  const { supabase } = await requireFinanceAccess("full");
  const parsed = expenseUpdateSchema.safeParse({
    ...expenseValues(formData),
    id: formString(formData, "id"),
  });

  if (!parsed.success) {
    returnTo("/finance/expenses", "Check the expense fields and try again.", "error");
  }

  const { id, ...values } = parsed.data;
  const { data, error } = await supabase
    .from("expenses")
    .update(values)
    .eq("id", id)
    .eq("status", "active")
    .select("id")
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    returnTo(
      "/finance/expenses",
      "No active expense was changed; it may already be voided.",
      "error"
    );
  }

  revalidatePath("/finance");
  revalidatePath("/finance/expenses");
  returnTo("/finance/expenses", "Expense updated.", "success");
}

export async function voidExpense(formData: FormData) {
  const { supabase } = await requireFinanceAccess("full");
  const parsed = voidRecordSchema.safeParse({
    id: formString(formData, "id"),
    reason: formString(formData, "reason"),
  });

  if (!parsed.success) {
    returnTo("/finance/expenses", "Enter a reason to void the expense.", "error");
  }

  const { data, error } = await supabase
    .from("expenses")
    .update({ status: "void", void_reason: parsed.data.reason })
    .eq("id", parsed.data.id)
    .eq("status", "active")
    .select("id")
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    returnTo(
      "/finance/expenses",
      "No active expense was voided; check its current status.",
      "error"
    );
  }

  revalidatePath("/finance");
  revalidatePath("/finance/expenses");
  returnTo("/finance/expenses", "Expense voided; its history is retained.", "success");
}

export async function createExpenseCategory(formData: FormData) {
  const { supabase } = await requireFinanceAccess("full");
  const parsed = categorySchema.safeParse({
    name: formString(formData, "name"),
  });

  if (!parsed.success) {
    returnTo("/finance/categories", "Enter a category name.", "error");
  }

  const { error } = await supabase
    .from("expense_categories")
    .insert(parsed.data);

  if (error) {
    console.error("Expense category insert failed", { code: error.code });
    returnTo(
      "/finance/categories",
      "The category could not be saved. The hosted database rejected the request.",
      "error"
    );
  }

  revalidatePath("/finance/categories");
  revalidatePath("/finance/expenses");
  revalidatePath("/finance");
  returnTo("/finance/categories", "Category added.", "success");
}

export async function updateExpenseCategory(formData: FormData) {
  const { supabase } = await requireFinanceAccess("full");
  const parsed = categoryUpdateSchema.safeParse({
    id: formString(formData, "id"),
    name: formString(formData, "name"),
    is_active: formData.get("is_active") === "on" ? "on" : "off",
  });

  if (!parsed.success) {
    returnTo("/finance/categories", "Check the category name and try again.", "error");
  }

  const { id, ...values } = parsed.data;
  const { data, error } = await supabase
    .from("expense_categories")
    .update(values)
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Expense category update failed", { code: error.code });
    returnTo(
      "/finance/categories",
      "The category could not be updated. The hosted database rejected the request.",
      "error"
    );
  }

  if (!data) {
    returnTo("/finance/categories", "Category was not found or changed.", "error");
  }

  revalidatePath("/finance/categories");
  revalidatePath("/finance/expenses");
  revalidatePath("/finance");
  returnTo("/finance/categories", "Category updated.", "success");
}

export async function createStarterExpenseCategories() {
  const { profile, supabase } = await requireFinanceAccess("full");

  if (profile.role !== "super_admin") {
    returnTo(
      "/finance/categories",
      "Only the Super Administrator can create starter categories.",
      "error"
    );
  }

  const starterCategories = [
    "Website & domain",
    "Software & subscriptions",
    "Hosting & servers",
    "Internet & phone",
    "Office & rent",
    "Equipment",
    "Salaries & contractors",
    "Marketing & advertising",
    "Bank & payment fees",
    "Professional services",
    "Travel & transport",
    "Training",
    "Taxes & licences",
    "Other",
  ];

  const { data: existingCategories, error: lookupError } = await supabase
    .from("expense_categories")
    .select("name");

  if (lookupError) {
    console.error("Starter expense category lookup failed", {
      code: lookupError.code,
    });
    returnTo(
      "/finance/categories",
      "Starter categories could not be checked. The hosted finance migration or permission may be unavailable.",
      "error"
    );
  }

  const existingNames = new Set(
    existingCategories.map((category) => category.name.trim().toLowerCase())
  );
  const missingCategories = starterCategories
    .filter((name) => !existingNames.has(name.toLowerCase()))
    .map((name) => ({ name }));

  if (missingCategories.length === 0) {
    returnTo(
      "/finance/categories",
      "All starter categories already exist.",
      "success"
    );
  }

  const { error } = await supabase
    .from("expense_categories")
    .insert(missingCategories);

  if (error) {
    console.error("Starter expense category insert failed", {
      code: error.code,
    });
    returnTo(
      "/finance/categories",
      "Starter categories could not be created because the hosted database rejected the request.",
      "error"
    );
  }

  revalidatePath("/finance/categories");
  revalidatePath("/finance/expenses");
  revalidatePath("/finance");
  returnTo(
    "/finance/categories",
    missingCategories.length === 1
      ? "1 starter category created."
      : `${missingCategories.length} starter categories created.`,
    "success"
  );
}

export async function softDeletePayment(formData: FormData) {
  const { supabase } = await requireFinanceSoftDeleteAccess("/finance/payments");
  const parsed = voidRecordSchema.safeParse({
    id: formString(formData, "id"),
    reason: formString(formData, "reason"),
  });

  if (!parsed.success) {
    returnTo(
      "/finance/payments",
      "Enter a reason to delete the payment.",
      "error"
    );
  }

  const { error } = await supabase.rpc("soft_delete_finance_payment", {
    target_payment_id: parsed.data.id,
    reason: parsed.data.reason,
  });

  if (error) {
    throw error;
  }

  revalidatePath("/finance");
  revalidatePath("/finance/payments");
  returnTo(
    "/finance/payments",
    "Payment deleted; its history is retained.",
    "success"
  );
}

export async function restorePayment(formData: FormData) {
  const { supabase } = await requireFinanceSoftDeleteAccess("/finance/payments");
  const id = z.uuid().safeParse(formString(formData, "id"));

  if (!id.success) {
    returnTo("/finance/payments", "Invalid payment.", "error");
  }

  const { error } = await supabase.rpc("restore_finance_payment", {
    target_payment_id: id.data,
  });

  if (error) {
    throw error;
  }

  revalidatePath("/finance");
  revalidatePath("/finance/payments");
  returnTo("/finance/payments", "Payment restored.", "success");
}

export async function softDeleteExpense(formData: FormData) {
  const { supabase } = await requireFinanceSoftDeleteAccess("/finance/expenses");
  const parsed = voidRecordSchema.safeParse({
    id: formString(formData, "id"),
    reason: formString(formData, "reason"),
  });

  if (!parsed.success) {
    returnTo(
      "/finance/expenses",
      "Enter a reason to delete the expense.",
      "error"
    );
  }

  const { error } = await supabase.rpc("soft_delete_finance_expense", {
    target_expense_id: parsed.data.id,
    reason: parsed.data.reason,
  });

  if (error) {
    throw error;
  }

  revalidatePath("/finance");
  revalidatePath("/finance/expenses");
  returnTo(
    "/finance/expenses",
    "Expense deleted; its history is retained.",
    "success"
  );
}

export async function restoreExpense(formData: FormData) {
  const { supabase } = await requireFinanceSoftDeleteAccess("/finance/expenses");
  const id = z.uuid().safeParse(formString(formData, "id"));

  if (!id.success) {
    returnTo("/finance/expenses", "Invalid expense.", "error");
  }

  const { error } = await supabase.rpc("restore_finance_expense", {
    target_expense_id: id.data,
  });

  if (error) {
    throw error;
  }

  revalidatePath("/finance");
  revalidatePath("/finance/expenses");
  returnTo("/finance/expenses", "Expense restored.", "success");
}
