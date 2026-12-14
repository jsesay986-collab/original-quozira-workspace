"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireFinanceAccess } from "@/lib/finance/access";
import { isLedgerEnabled } from "@/lib/finance/ledger-availability";
import {
  journalEntrySchema,
  ledgerAccountSchema,
  ledgerAccountUpdateSchema,
} from "@/lib/finance/ledger";
import { formString } from "@/lib/finance/validation";

const LEDGER_PATH = "/finance/ledger";

function returnTo(message: string, kind: "success" | "error"): never {
  const query = new URLSearchParams({ message, kind });
  redirect(`${LEDGER_PATH}?${query.toString()}`);
}

async function requireLedgerAccess(level: "view" | "full" = "full") {
  if (!isLedgerEnabled()) {
    returnTo(
      "The ledger is disabled until its database migration is applied and verified.",
      "error"
    );
  }
  return requireFinanceAccess(level);
}

export async function createLedgerAccount(formData: FormData) {
  const { profile, supabase } = await requireLedgerAccess();
  const parsed = ledgerAccountSchema.safeParse({
    code: formString(formData, "code"),
    name: formString(formData, "name"),
    account_type: formString(formData, "account_type"),
    is_active: formString(formData, "is_active") || "on",
    notes: formString(formData, "notes"),
  });

  if (!parsed.success) {
    returnTo(parsed.error.issues[0]?.message ?? "Invalid account.", "error");
  }

  const { error } = await supabase.from("ledger_accounts").insert({
    ...parsed.data,
    code: parsed.data.code.toUpperCase(),
    created_by: profile.id,
    updated_by: profile.id,
  });

  if (error) {
    returnTo(error.message, "error");
  }

  revalidatePath(LEDGER_PATH);
  returnTo("Ledger account created.", "success");
}

export async function updateLedgerAccount(formData: FormData) {
  const { supabase } = await requireLedgerAccess();
  const parsed = ledgerAccountUpdateSchema.safeParse({
    id: formString(formData, "id"),
    code: formString(formData, "code"),
    name: formString(formData, "name"),
    account_type: formString(formData, "account_type"),
    is_active: formString(formData, "is_active") || "on",
    notes: formString(formData, "notes"),
  });

  if (!parsed.success) {
    returnTo(parsed.error.issues[0]?.message ?? "Invalid account.", "error");
  }

  const { id, ...values } = parsed.data;
  const { error } = await supabase
    .from("ledger_accounts")
    .update({ ...values, code: values.code.toUpperCase() })
    .eq("id", id);

  if (error) {
    returnTo(error.message, "error");
  }

  revalidatePath(LEDGER_PATH);
  returnTo("Ledger account updated.", "success");
}

export async function createJournalEntry(input: unknown) {
  if (!isLedgerEnabled()) {
    return { ok: false as const, error: "The ledger is disabled." };
  }
  const { profile, supabase } = await requireFinanceAccess("full");
  const parsed = journalEntrySchema.safeParse(input);

  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Invalid journal entry.",
    };
  }

  const debitTotal = parsed.data.lines.reduce((sum, l) => sum + l.debit, 0);
  const creditTotal = parsed.data.lines.reduce((sum, l) => sum + l.credit, 0);
  if (Math.abs(debitTotal - creditTotal) > 0.005) {
    return {
      ok: false as const,
      error: "Debits and credits must balance before saving.",
    };
  }

  const { data: entry, error: entryError } = await supabase
    .from("journal_entries")
    .insert({
      entry_date: parsed.data.entry_date,
      description: parsed.data.description,
      reference: parsed.data.reference,
      created_by: profile.id,
      updated_by: profile.id,
    })
    .select("id")
    .single();

  if (entryError || !entry) {
    return { ok: false as const, error: entryError?.message ?? "Insert failed." };
  }

  const { error: linesError } = await supabase.from("journal_lines").insert(
    parsed.data.lines.map((line) => ({
      journal_entry_id: entry.id,
      ledger_account_id: line.ledger_account_id,
      debit: line.debit,
      credit: line.credit,
      memo: line.memo,
    }))
  );

  if (linesError) {
    await supabase.from("journal_entries").delete().eq("id", entry.id);
    return { ok: false as const, error: linesError.message };
  }

  revalidatePath(LEDGER_PATH);
  return { ok: true as const };
}

export async function setJournalEntryStatus(formData: FormData) {
  const { supabase } = await requireLedgerAccess();
  const id = formString(formData, "id");
  const status = formString(formData, "status");

  if (!id || (status !== "posted" && status !== "void" && status !== "draft")) {
    returnTo("Invalid journal entry action.", "error");
  }

  const { data: updated, error } = await supabase
    .from("journal_entries")
    .update({ status })
    .eq("id", id)
    .select("id");

  if (error) {
    returnTo(error.message, "error");
  }
  if (!updated || updated.length === 0) {
    returnTo("Journal entry could not be updated.", "error");
  }

  revalidatePath(LEDGER_PATH);
  returnTo(
    status === "posted"
      ? "Journal entry posted."
      : status === "void"
        ? "Journal entry voided."
        : "Journal entry saved as draft.",
    "success"
  );
}

export async function deleteJournalEntry(formData: FormData) {
  const { supabase } = await requireLedgerAccess();
  const id = formString(formData, "id");

  if (!id) {
    returnTo("Missing journal entry id.", "error");
  }

  const { error } = await supabase
    .from("journal_entries")
    .delete()
    .eq("id", id);

  if (error) {
    returnTo(error.message, "error");
  }

  revalidatePath(LEDGER_PATH);
  returnTo("Draft journal entry deleted.", "success");
}

export async function addJournalLine(formData: FormData) {
  const { supabase } = await requireLedgerAccess();
  const journalEntryId = formString(formData, "journal_entry_id");
  const ledgerAccountId = formString(formData, "ledger_account_id");
  const debit = Number(formString(formData, "debit") || "0");
  const credit = Number(formString(formData, "credit") || "0");
  const memo = formString(formData, "memo");

  if (!journalEntryId || !ledgerAccountId || !Number.isFinite(debit) || !Number.isFinite(credit)) {
    returnTo("Invalid journal line.", "error");
  }
  if ((debit > 0) === (credit > 0)) {
    returnTo("Each line needs either a debit or a credit.", "error");
  }

  const { error } = await supabase.from("journal_lines").insert({
    journal_entry_id: journalEntryId,
    ledger_account_id: ledgerAccountId,
    debit,
    credit,
    memo: memo || null,
  });

  if (error) {
    returnTo(error.message, "error");
  }

  revalidatePath(LEDGER_PATH);
  returnTo("Journal line added.", "success");
}

export async function deleteJournalLine(formData: FormData) {
  const { supabase } = await requireLedgerAccess();
  const id = formString(formData, "id");

  if (!id) {
    returnTo("Missing journal line id.", "error");
  }

  const { error } = await supabase.from("journal_lines").delete().eq("id", id);

  if (error) {
    returnTo(error.message, "error");
  }

  revalidatePath(LEDGER_PATH);
  returnTo("Journal line removed.", "success");
}
