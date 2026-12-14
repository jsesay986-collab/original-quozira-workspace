"use server";

import { revalidatePath } from "next/cache";
import { requireFinanceAccess } from "@/lib/finance/access";
import { isBankAccountsEnabled } from "@/lib/finance/bank-availability";
import {
  bankImportSchema,
  type BankImportPayload,
} from "@/lib/finance/bank-import";

const BANK_PATH = "/finance/bank";

export type ImportResult =
  | { ok: true; imported: number }
  | { ok: false; error: string };

export async function importBankStatement(
  payload: BankImportPayload
): Promise<ImportResult> {
  if (!isBankAccountsEnabled()) {
    return {
      ok: false,
      error:
        "Bank accounts are disabled until their database migration is applied and verified.",
    };
  }

  const { profile, supabase } = await requireFinanceAccess("full");
  const parsed = bankImportSchema.safeParse(payload);

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid import payload.",
    };
  }

  const { bank_account_id, file_name, rows } = parsed.data;

  const { data: transactions, error: txError } = await supabase
    .from("bank_transactions")
    .insert(
      rows.map((row) => ({
        bank_account_id,
        transaction_date: row.transaction_date,
        description: row.description,
        amount: row.amount,
        category: row.category,
        reference: row.reference,
        created_by: profile.id,
        updated_by: profile.id,
      }))
    )
    .select("id");

  if (txError) {
    return { ok: false, error: txError.message };
  }

  const ids = (transactions ?? []).map((row) => row.id);

  const { data: batch, error: batchError } = await supabase
    .from("bank_import_batches")
    .insert({
      bank_account_id,
      file_name,
      row_count: ids.length,
      imported_by: profile.id,
    })
    .select("id")
    .single();

  if (batchError || !batch) {
    return {
      ok: false,
      error: `Transactions imported but the batch record failed: ${batchError?.message ?? "unknown error"}`,
    };
  }

  const { error: linkError } = await supabase
    .from("bank_transactions")
    .update({ import_batch_id: batch.id })
    .in("id", ids);

  if (linkError) {
    return {
      ok: false,
      error: `Transactions imported but batch linking failed: ${linkError.message}`,
    };
  }

  revalidatePath(BANK_PATH);
  return { ok: true, imported: ids.length };
}
