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
  if (numberError) throw numberError;

  const { data: invoice, error: invoiceError } = await supabase
    .from("invoices")
    .insert({
      invoice_number: invoiceNumber,
      quotation_id: quotationId?.data ?? null,
      client_id: clientId.data,
      status: "draft",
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
  if (invoiceError) throw invoiceError;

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
  if (itemsError) throw itemsError;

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
  if (error) throw error;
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
  const { profile, supabase } = await requireFinanceAccess("full");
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

  const { data: claim, error: claimError } = await supabase
    .from("invoice_payment_claims")
    .select("id, invoice_id, client_id, amount, currency, payment_method, transaction_reference, status")
    .eq("id", claimId.data)
    .maybeSingle();
  if (claimError) throw claimError;
  if (!claim) return { message: "The payment claim could not be found." };
  if (claim.status !== "pending") {
    return { message: "This payment claim has already been reviewed." };
  }

  if (decision.data === "rejected") {
    const { error } = await supabase
      .from("invoice_payment_claims")
      .update({
        status: "rejected",
        reviewed_by: profile.id,
        reviewed_at: new Date().toISOString(),
        review_note: reviewNote,
      })
      .eq("id", claim.id)
      .eq("status", "pending");
    if (error) throw error;
  } else {
    const { data: invoice, error: invoiceError } = await supabase
      .from("invoices")
      .select("id, invoice_number, amount_paid, balance_due, total, currency, status")
      .eq("id", claim.invoice_id)
      .maybeSingle();
    if (invoiceError) throw invoiceError;
    if (!invoice) return { message: "The linked invoice could not be found." };
    if (invoice.status === "void" || Number(invoice.balance_due) <= 0) {
      return { message: "This invoice no longer has an outstanding balance." };
    }
    if (claim.currency !== invoice.currency) {
      return { message: "The payment claim currency does not match the invoice." };
    }
    if (
      Math.round(Number(claim.amount) * 100) >
      Math.round(Number(invoice.balance_due) * 100)
    ) {
      return {
        message:
          "The claimed amount exceeds the invoice balance. Reject this claim and ask the client to resubmit the correct amount.",
      };
    }

    const amountPaid = Number(invoice.amount_paid) + Number(claim.amount);
    const balanceDue = Math.max(0, Number(invoice.total) - amountPaid);
    const status = balanceDue === 0 ? "paid" : "partial";

    const { error: paymentError } = await supabase
      .from("payments_received")
      .insert({
        received_on: new Date().toISOString().slice(0, 10),
        client_id: claim.client_id,
        amount: Number(claim.amount),
        currency: claim.currency,
        method: claim.payment_method,
        reference: claim.transaction_reference,
        invoice_reference: invoice.invoice_number,
        note: reviewNote,
        status: "active",
      });
    if (paymentError) throw paymentError;

    const { error: invoiceUpdateError } = await supabase
      .from("invoices")
      .update({
        amount_paid: amountPaid,
        balance_due: balanceDue,
        status,
        updated_by: profile.id,
      })
      .eq("id", invoice.id);
    if (invoiceUpdateError) throw invoiceUpdateError;

    const { error: claimUpdateError } = await supabase
      .from("invoice_payment_claims")
      .update({
        status: "approved",
        reviewed_by: profile.id,
        reviewed_at: new Date().toISOString(),
        review_note: reviewNote,
      })
      .eq("id", claim.id)
      .eq("status", "pending");
    if (claimUpdateError) throw claimUpdateError;
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: profile.id,
      action: `finance.invoice_payment_claim_${decision.data}`,
      entity_type: "invoice_payment_claim",
      entity_id: claim.id,
      new_data: {
        invoice_id: claim.invoice_id,
        amount: claim.amount,
        decision: decision.data,
        review_note: reviewNote,
      },
    },
    createSupabaseAdminClient()
  );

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
