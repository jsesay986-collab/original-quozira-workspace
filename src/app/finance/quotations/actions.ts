"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isPhase7Enabled } from "@/lib/phase7/availability";
import { calculateDocumentTotals, documentLineSchema } from "@/lib/phase7/documents";
import { requireFinanceAccess } from "@/lib/finance/access";
import { recordAuditEvent } from "@/lib/auth/audit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type QuotationActionState = {
  message?: string;
  success?: boolean;
};

export async function createQuotation(
  _previousState: QuotationActionState,
  formData: FormData
): Promise<QuotationActionState> {
  if (!isPhase7Enabled()) {
    return { message: "Phase 7 quotations are not enabled." };
  }

  const { profile, supabase } = await requireFinanceAccess("full");
  const clientId = z.uuid().safeParse(formData.get("clientId"));
  const issueDate = z.iso.date().safeParse(formData.get("issueDate"));
  const expiryDate = z.iso.date().safeParse(formData.get("expiryDate"));
  const taxPercent = z.coerce.number().min(0).max(100).safeParse(
    formData.get("taxPercent")
  );

  if (!clientId.success || !issueDate.success || !expiryDate.success) {
    return { message: "Choose a client and valid quotation dates." };
  }
  if (!taxPercent.success) {
    return { message: "Tax percent must be from 0 to 100." };
  }
  if (expiryDate.data < issueDate.data) {
    return { message: "The expiry date cannot be before the issue date." };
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
    return { message: "Enter at least one valid quotation line." };
  }

  const validLines = lines.map((line) => line.data as z.infer<typeof documentLineSchema>);
  const totals = calculateDocumentTotals(validLines, taxPercent.data);
  const prefix = z.string().trim().max(20).optional().parse(
    formData.get("numberPrefix") || undefined
  );

  const { data: quotationNumber, error: numberError } = await supabase.rpc(
    "next_finance_document_number",
    {
      target_document_type: "quotation",
      target_prefix: prefix ?? null,
    }
  );
  if (numberError) {
    console.error("Quotation number generation failed", {
      code: numberError.code,
    });
    return {
      message:
        "The quotation could not be created. The hosted finance migration or finance permission may not be available.",
    };
  }

  const { data: quotation, error: quotationError } = await supabase
    .from("quotations")
    .insert({
      quotation_number: quotationNumber,
      client_id: clientId.data,
      status: "sent",
      issue_date: issueDate.data,
      expiry_date: expiryDate.data,
      currency: "USD",
      subtotal: totals.subtotal,
      tax_total: totals.taxTotal,
      total: totals.total,
      notes: z.string().trim().max(8000).nullish().parse(
        formData.get("notes") || null
      ),
      created_by: profile.id,
      updated_by: profile.id,
    })
    .select("id, quotation_number")
    .single();

  if (quotationError) {
    console.error("Quotation insert failed", { code: quotationError.code });
    return {
      message:
        "The quotation could not be saved. The hosted quotation table or permission may not be available.",
    };
  }

  const { error: itemsError } = await supabase
    .from("quotation_items")
    .insert(
      validLines.map((line, index) => ({
        quotation_id: quotation.id,
        description: line.description,
        quantity: line.quantity,
        unit_price: line.unitPrice,
        line_total: Math.round(line.quantity * line.unitPrice * 100) / 100,
        sort_order: index,
      }))
    );
  if (itemsError) {
    console.error("Quotation lines insert failed", { code: itemsError.code });
    return {
      message:
        "The quotation was created but its lines could not be saved. Stop and check the hosted migration state.",
    };
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: profile.id,
      action: "finance.quotation_created",
      entity_type: "quotation",
      entity_id: quotation.id,
      new_data: {
        quotation_number: quotation.quotation_number,
        client_id: clientId.data,
        total: totals.total,
      },
    },
    createSupabaseAdminClient()
  );

  revalidatePath("/finance/quotations");
  revalidatePath("/portal/quotations");
  return {
    message: `Quotation ${quotation.quotation_number} created.`,
    success: true,
  };
}

export async function updateQuotationStatus(
  _previousState: QuotationActionState,
  formData: FormData
): Promise<QuotationActionState> {
  if (!isPhase7Enabled()) {
    return { message: "Phase 7 quotations are not enabled." };
  }
  const { profile, supabase } = await requireFinanceAccess("full");
  const quotationId = z.uuid().safeParse(formData.get("quotationId"));
  const status = z.enum(["draft", "sent", "accepted", "declined", "expired"]).safeParse(
    formData.get("status")
  );
  if (!quotationId.success || !status.success) {
    return { message: "Choose a valid quotation and status." };
  }

  const { data: updated, error } = await supabase
    .from("quotations")
    .update({ status: status.data, updated_by: profile.id })
    .eq("id", quotationId.data)
    .select("id, quotation_number, status")
    .maybeSingle();
  if (error) throw error;
  if (!updated) return { message: "The quotation could not be found." };

  await recordAuditEvent(
    supabase,
    {
      actor_id: profile.id,
      action: "finance.quotation_status_updated",
      entity_type: "quotation",
      entity_id: updated.id,
      new_data: { status: updated.status },
    },
    createSupabaseAdminClient()
  );
  revalidatePath("/finance/quotations");
  return { message: "Quotation status updated.", success: true };
}
