"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireClientProfile } from "@/lib/auth/guards";
import { isPhase7Enabled } from "@/lib/phase7/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type InvoiceClaimActionState = {
  message?: string;
  success?: boolean;
};

export async function submitInvoicePaymentClaim(
  _previousState: InvoiceClaimActionState,
  formData: FormData
): Promise<InvoiceClaimActionState> {
  if (!isPhase7Enabled()) {
    return { message: "Invoices are not enabled in this environment." };
  }

  const profile = await requireClientProfile();
  const supabase = await createSupabaseServerClient();
  const parsed = z.object({
    invoiceId: z.uuid(),
    amount: z.coerce.number().positive().max(9999999999),
    currency: z.string().trim().regex(/^[A-Z]{3}$/),
    paymentMethod: z.enum(["bank_transfer", "card", "mobile_money", "cash", "other"]),
    transactionReference: z.string().trim().min(1).max(300),
    note: z.string().trim().max(5000).transform((value) => value || null),
  }).safeParse({
    invoiceId: formData.get("invoiceId"),
    amount: formData.get("amount"),
    currency: formData.get("currency"),
    paymentMethod: formData.get("paymentMethod"),
    transactionReference: formData.get("transactionReference"),
    note: formData.get("note"),
  });

  if (!parsed.success) {
    return { message: parsed.error.issues[0]?.message ?? "Check the payment details." };
  }

  const { data: membership, error: membershipError } = await supabase
    .from("client_users")
    .select("client_id")
    .eq("user_id", profile.id)
    .maybeSingle();
  if (membershipError) throw membershipError;
  if (!membership) return { message: "Your client membership could not be found." };

  const { data: invoice, error: invoiceError } = await supabase
    .from("invoices")
    .select("id, client_id, currency, status, balance_due")
    .eq("id", parsed.data.invoiceId)
    .eq("client_id", membership.client_id)
    .maybeSingle();
  if (invoiceError) throw invoiceError;
  if (!invoice) return { message: "The invoice could not be found for your account." };
  if (invoice.status === "paid" || invoice.status === "void") {
    return { message: "This invoice is not available for a payment claim." };
  }
  if (parsed.data.currency !== invoice.currency) {
    return { message: `Use ${invoice.currency} for this invoice.` };
  }
  if (parsed.data.amount > Number(invoice.balance_due)) {
    return { message: `The claim cannot exceed the unpaid balance of ${invoice.balance_due}.` };
  }

  const { error: claimError } = await supabase
    .from("invoice_payment_claims")
    .insert({
      invoice_id: invoice.id,
      client_id: membership.client_id,
      submitted_by: profile.id,
      amount: parsed.data.amount,
      currency: parsed.data.currency,
      payment_method: parsed.data.paymentMethod,
      transaction_reference: parsed.data.transactionReference,
      note: parsed.data.note,
      status: "pending",
    });
  if (claimError) throw claimError;

  revalidatePath("/portal/invoices");
  revalidatePath("/finance/invoices");
  return {
    message: "Payment claim submitted. It is awaiting Finance approval.",
    success: true,
  };
}
