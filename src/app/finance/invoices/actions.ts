"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isPhase7Enabled } from "@/lib/phase7/availability";
import { calculateDocumentTotals, documentLineSchema } from "@/lib/phase7/documents";
import { requireFinanceAccess } from "@/lib/finance/access";
import { recordAuditEvent } from "@/lib/auth/audit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type InvoiceActionState = {
  message?: string;
  success?: boolean;
};

export async function createInvoice(
  _previousState: InvoiceActionState,
  formData: FormData
): Promise<InvoiceActionState> {
  if (!isPhase7Enabled()) {
    return { message: "Phase 7 invoices are not enabled." };
  }

  const { profile, supabase } = await requireFinanceAccess("full");
  const clientId = z.uuid().safeParse(formData.get("clientId"));
  const issueDate = z.iso.date().safeParse(formData.get("issueDate"));
  const dueDate = z.iso.date().safeParse(formData.get("dueDate"));
  const taxPercent = z.coerce.number().min(0).max(100).safeParse(
    formData.get("taxPercent")
  );
  const quotationIdValue = formData.get("quotationId");
  const quotationId =
    typeof quotationIdValue === "string" && quotationIdValue
      ? z.uuid().safeParse(quotationIdValue)
      : null;

  if (!clientId.success || !issueDate.success || !dueDate.success) {
    return { message: "Choose a client and valid invoice dates." };
  }
  if (quotationId && !quotationId.success) {
    return { message: "Choose a valid linked quotation." };
  }
  if (!taxPercent.success) {
    return { message: "Tax percent must be from 0 to 100." };
  }
  if (dueDate.data < issueDate.data) {
    return { message: "The due date cannot be before the issue date." };
  }

  const descriptions = formData.getAll("description");
  const quantities = formData.getAll("quantity");
  const unitPrices = formData.getAll("unitPrice");
  const lines = descriptions.map((description, index) =>
    documentLineSchema.safeParse({
      description,
      quantity: Number(quantities[index]),
      unitPrice: Number(unitPrices[index]),
    })
  );
  if (lines.length === 0 || lines.some((line) => !line.success)) {
    return { message: "Enter at least one valid invoice line." };
  }

  const validLines = lines.map((line) => line.data as z.infer<typeof documentLineSchema>);
  const totals = calculateDocumentTotals(validLines, taxPercent.data);
  const prefix = z.string().trim().max(20).optional().parse(
    formData.get("numberPrefix") || undefined
  );
  const { data: invoiceNumber, error: numberError } = await supabase.rpc(
    "next_finance_document_number",
    {
      target_document_type: "invoice",
      target_prefix: prefix ?? null,
    }
  );
  if (numberError) {
    console.error("Invoice number generation failed", { code: numberError.code });
    return {
      message:
        "The invoice could not be created. The hosted finance migration or permission may not be available.",
    };
  }

  const { data: invoice, error: invoiceError } = await supabase
    .from("invoices")
    .insert({
      invoice_number: invoiceNumber,
      quotation_id: quotationId?.data ?? null,
      client_id: clientId.data,
      status: "sent",
      issue_date: issueDate.data,
      due_date: dueDate.data,
      currency: "USD",
      subtotal: totals.subtotal,
      tax_total: totals.taxTotal,
      total: totals.total,
      amount_paid: 0,
      balance_due: totals.total,
      notes: z.string().trim().max(8000).nullish().parse(
        formData.get("notes") || null
      ),
      created_by: profile.id,
      updated_by: profile.id,
    })
    .select("id, invoice_number")
    .single();
  if (invoiceError) {
    console.error("Invoice insert failed", { code: invoiceError.code });
    return {
      message:
        "The invoice could not be saved. The hosted invoice table or permission may not be available.",
    };
  }

  const { error: itemsError } = await supabase
    .from("invoice_items")
    .insert(
      validLines.map((line, index) => ({
        invoice_id: invoice.id,
        description: line.description,
        quantity: line.quantity,
        unit_price: line.unitPrice,
        line_total: Math.round(line.quantity * line.unitPrice * 100) / 100,
        sort_order: index,
      }))
    );
  if (itemsError) {
    console.error("Invoice lines insert failed", { code: itemsError.code });
    return {
      message:
        "The invoice was created but its lines could not be saved. Stop and check the hosted migration state.",
    };
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: profile.id,
      action: "finance.invoice_created",
      entity_type: "invoice",
      entity_id: invoice.id,
      new_data: {
        invoice_number: invoice.invoice_number,
        client_id: clientId.data,
        quotation_id: quotationId?.data ?? null,
        total: totals.total,
      },
    },
    createSupabaseAdminClient()
  );

  revalidatePath("/finance/invoices");
  revalidatePath("/portal/invoices");
  return {
    message: `Invoice ${invoice.invoice_number} created.`,
    success: true,
  };
}

export async function updateInvoiceStatus(
  _previousState: InvoiceActionState,
  formData: FormData
): Promise<InvoiceActionState> {
  if (!isPhase7Enabled()) {
    return { message: "Phase 7 invoices are not enabled." };
  }
  const { profile, supabase } = await requireFinanceAccess("full");
  const invoiceId = z.uuid().safeParse(formData.get("invoiceId"));
  const status = z.enum(["draft", "sent", "partial", "paid", "void"]).safeParse(
    formData.get("status")
  );
  if (!invoiceId.success || !status.success) {
    return { message: "Choose a valid invoice and status." };
  }

  const { data: currentInvoice, error: currentInvoiceError } = await supabase
    .from("invoices")
    .select("id, balance_due")
    .eq("id", invoiceId.data)
    .maybeSingle();
  if (currentInvoiceError) throw currentInvoiceError;
  if (!currentInvoice) return { message: "The invoice could not be found." };
  if (status.data === "paid" && Number(currentInvoice.balance_due) > 0) {
    return {
      message:
        "Approve a payment claim or record the full payment before marking this invoice paid.",
    };
  }

  const { data: updated, error } = await supabase
    .from("invoices")
    .update({ status: status.data, updated_by: profile.id })
    .eq("id", invoiceId.data)
    .select("id, invoice_number, status")
    .maybeSingle();
  if (error) {
    console.error("Invoice status update failed", { code: error.code });
    return {
      message:
        "The invoice status could not be updated. The hosted invoice migration or permission may not be available.",
    };
  }
  if (!updated) return { message: "The invoice could not be found." };

  await recordAuditEvent(
    supabase,
    {
      actor_id: profile.id,
      action: "finance.invoice_status_updated",
      entity_type: "invoice",
      entity_id: updated.id,
      new_data: { status: updated.status },
    },
    createSupabaseAdminClient()
  );
  revalidatePath("/finance/invoices");
  revalidatePath("/portal/invoices");
  revalidatePath("/portal/services");
  return { message: "Invoice status updated.", success: true };
}

export async function reviewInvoicePaymentClaim(
  _previousState: InvoiceActionState,
  formData: FormData
): Promise<InvoiceActionState> {
  if (!isPhase7Enabled()) {
    return { message: "Phase 7 invoices are not enabled." };
  }
  const { supabase } = await requireFinanceAccess("full");
  const claimId = z.uuid().safeParse(formData.get("claimId"));
  const decision = z.enum(["approved", "rejected"]).safeParse(
    formData.get("decision")
  );
  const reviewNote = z.string().trim().max(5000).nullish().parse(
    formData.get("reviewNote") || null
  );
  if (!claimId.success || !decision.success) {
    return { message: "Choose a valid payment claim and decision." };
  }

  const { data: result, error } = await supabase.rpc(
    "review_invoice_payment_claim",
    {
      target_claim_id: claimId.data,
      target_decision: decision.data,
      target_review_note: reviewNote ?? null,
    }
  );
  if (error) {
    console.error("Payment claim review failed", { code: error.code });
    return {
      message:
        "The payment claim could not be reviewed. The hosted claim migration or permission may not be available.",
    };
  }
  if (result === "not_found") {
    return { message: "The payment claim could not be found." };
  }
  if (result === "already_reviewed") {
    return { message: "This payment claim has already been reviewed." };
  }
  if (result === "claim_changed") {
    return {
      message: "This payment claim changed while it was being reviewed. Reload and retry.",
    };
  }
  if (result === "invoice_not_found") {
    return { message: "The linked invoice could not be found." };
  }
  if (result === "invoice_not_payable") {
    return { message: "This invoice no longer has an outstanding balance." };
  }
  if (result === "currency_mismatch") {
    return { message: "The payment claim currency does not match the invoice." };
  }
  if (result === "invoice_client_mismatch") {
    return { message: "The payment claim is not linked to the invoice's client." };
  }
  if (result === "amount_exceeds_balance") {
    return {
      message:
        "The claimed amount exceeds the invoice balance. Reject this claim and ask the client to resubmit the correct amount.",
    };
  }
  if (result !== decision.data) {
    throw new Error("The payment claim review returned an unexpected result.");
  }

  revalidatePath("/finance/invoices");
  revalidatePath("/finance/payments");
  revalidatePath("/portal/invoices");
  revalidatePath("/portal/services");
  return {
    message:
      decision.data === "approved"
        ? "Payment claim approved and invoice totals updated."
        : "Payment claim rejected.",
    success: true,
  };
}
