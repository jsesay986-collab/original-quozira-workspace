"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireFinanceAccess } from "@/lib/finance/access";
import { isBankAccountsEnabled } from "@/lib/finance/bank-availability";
import {
  bankAccountSchema,
  bankAccountUpdateSchema,
  bankTransactionSchema,
  bankTransactionUpdateSchema,
} from "@/lib/finance/bank";
import { formString } from "@/lib/finance/validation";

const BANK_PATH = "/finance/bank";

function returnTo(message: string, kind: "success" | "error"): never {
  const query = new URLSearchParams({ message, kind });
  redirect(`${BANK_PATH}?${query.toString()}`);
}

async function requireBankAccess(level: "view" | "full" = "full") {
  if (!isBankAccountsEnabled()) {
    returnTo(
      "Bank accounts are disabled until their database migration is applied and verified.",
      "error"
    );
  }
  return requireFinanceAccess(level);
}

function accountValues(formData: FormData) {
  return {
    name: formString(formData, "name"),
    bank_name: formString(formData, "bank_name"),
    account_number: formString(formData, "account_number"),
    account_type: formString(formData, "account_type"),
    currency: formString(formData, "currency") || "USD",
    opening_balance: formString(formData, "opening_balance"),
    opening_balance_date: formString(formData, "opening_balance_date"),
    is_active: formString(formData, "is_active") || "off",
    notes: formString(formData, "notes"),
  };
}

function transactionValues(formData: FormData) {
  return {
    bank_account_id: formString(formData, "bank_account_id"),
    transaction_date: formString(formData, "transaction_date"),
    description: formString(formData, "description"),
    amount: formString(formData, "amount"),
    category: formString(formData, "category"),
    reference: formString(formData, "reference"),
    matched_invoice_id: formString(formData, "matched_invoice_id"),
    notes: formString(formData, "notes"),
  };
}

export async function createBankAccount(formData: FormData) {
  const { profile, supabase } = await requireBankAccess();
  const parsed = bankAccountSchema.safeParse(accountValues(formData));

  if (!parsed.success) {
    returnTo(parsed.error.issues[0]?.message ?? "Invalid account details.", "error");
  }

  const { error } = await supabase.from("bank_accounts").insert({
    ...parsed.data,
    created_by: profile.id,
    updated_by: profile.id,
  });

  if (error) {
    returnTo(error.message, "error");
  }

  revalidatePath(BANK_PATH);
  returnTo("Bank account created.", "success");
}

export async function updateBankAccount(formData: FormData) {
  const { supabase } = await requireBankAccess();
  const parsed = bankAccountUpdateSchema.safeParse({
    ...accountValues(formData),
    id: formString(formData, "id"),
  });

  if (!parsed.success) {
    returnTo(parsed.error.issues[0]?.message ?? "Invalid account details.", "error");
  }

  const { id, ...values } = parsed.data;
  const { error } = await supabase
    .from("bank_accounts")
    .update(values)
    .eq("id", id);

  if (error) {
    returnTo(error.message, "error");
  }

  revalidatePath(BANK_PATH);
  returnTo("Bank account updated.", "success");
}

export async function createBankTransaction(formData: FormData) {
  const { profile, supabase } = await requireBankAccess();
  const parsed = bankTransactionSchema.safeParse(transactionValues(formData));

  if (!parsed.success) {
    returnTo(parsed.error.issues[0]?.message ?? "Invalid transaction details.", "error");
  }

  const { error } = await supabase.from("bank_transactions").insert({
    ...parsed.data,
    created_by: profile.id,
    updated_by: profile.id,
  });

  if (error) {
    returnTo(error.message, "error");
  }

  revalidatePath(BANK_PATH);
  returnTo("Transaction recorded.", "success");
}

export async function updateBankTransaction(formData: FormData) {
  const { supabase } = await requireBankAccess();
  const parsed = bankTransactionUpdateSchema.safeParse({
    ...transactionValues(formData),
    id: formString(formData, "id"),
  });

  if (!parsed.success) {
    returnTo(parsed.error.issues[0]?.message ?? "Invalid transaction details.", "error");
  }

  const { id, ...values } = parsed.data;
  const { error } = await supabase
    .from("bank_transactions")
    .update(values)
    .eq("id", id);

  if (error) {
    returnTo(error.message, "error");
  }

  revalidatePath(BANK_PATH);
  returnTo("Transaction updated.", "success");
}

export async function setBankTransactionReconciled(formData: FormData) {
  const { supabase } = await requireBankAccess();
  const id = formString(formData, "id");
  const reconciled = formString(formData, "reconciled") === "on";

  if (!id) {
    returnTo("Missing transaction id.", "error");
  }

  const { error } = await supabase
    .from("bank_transactions")
    .update({ is_reconciled: reconciled })
    .eq("id", id);

  if (error) {
    returnTo(error.message, "error");
  }

  revalidatePath(BANK_PATH);
  returnTo(
    reconciled ? "Transaction marked as reconciled." : "Transaction unreconciled.",
    "success"
  );
}
