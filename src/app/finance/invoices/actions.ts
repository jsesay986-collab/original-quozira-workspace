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
  return { message: "Invoice status updated.", success: true };
}
