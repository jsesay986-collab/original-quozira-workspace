import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireClientProfile } from "@/lib/auth/guards";
import { areInvoicePaymentProofsEnabled } from "@/lib/finance/payment-proof-availability";
import { isPhase7Enabled } from "@/lib/phase7/availability";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const bucketName = "quozira-invoice-payment-proofs";
const maxProofSize = 4 * 1024 * 1024;
type AllowedContentType = "application/pdf" | "image/jpeg" | "image/png";
const allowedTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

function redirectToInvoices(request: NextRequest, message: string, success = false) {
  const url = new URL("/portal/invoices", request.url);
  url.searchParams.set("claimMessage", message);
  url.searchParams.set("claimSuccess", String(success));
  return NextResponse.redirect(url, 303);
}

function isAllowedContentType(
  contentType: string
): contentType is AllowedContentType {
  return allowedTypes.has(contentType);
}

function matchesMagicBytes(contentType: AllowedContentType, bytes: Uint8Array) {
  if (contentType === "application/pdf") {
    return new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-";
  }
  if (contentType === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  return (
    contentType === "image/png" &&
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  );
}

function safeFilename(filename: string, contentType: AllowedContentType) {
  const extension =
    contentType === "application/pdf"
      ? ".pdf"
      : contentType === "image/jpeg"
        ? ".jpg"
        : ".png";
  const basename = filename.split(/[\\/]/).pop() ?? "payment-proof";
  const cleaned = basename
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>:"|?*]/g, "_")
    .trim()
    .slice(0, 250);
  const name = cleaned.replace(/\.[^.]*$/, "").trim();
  return `${name || "payment-proof"}${extension}`;
}

async function removeClaimAfterUploadFailure(
  claimId: string,
  storagePath: string | null
) {
  const admin = createSupabaseAdminClient();
  if (storagePath) {
    const { error: storageCleanupError } = await admin.storage
      .from(bucketName)
      .remove([storagePath]);
    if (storageCleanupError) {
      throw new Error(
        `Payment proof upload failed and its object could not be removed: ${storageCleanupError.message}`
      );
    }
  }

  const { error: claimCleanupError } = await admin
    .from("invoice_payment_claims")
    .delete()
    .eq("id", claimId);
  if (claimCleanupError) {
    throw new Error(
      `Payment proof upload failed and its claim could not be removed: ${claimCleanupError.message}`
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ invoiceId: string }> }
) {
  if (!isPhase7Enabled()) {
    return redirectToInvoices(request, "Invoice claims are not enabled.");
  }

  const profile = await requireClientProfile();
  const { invoiceId } = await params;
  const parsedInvoiceId = z.uuid().safeParse(invoiceId);
  if (!parsedInvoiceId.success) {
    return redirectToInvoices(request, "The invoice could not be found.");
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maxProofSize + 64 * 1024) {
    return redirectToInvoices(request, "Payment proof files must be 4 MB or smaller.");
  }

  const formData = await request.formData();
  const parsed = z.object({
    amount: z.coerce.number().positive().max(9999999999),
    paymentMethod: z.enum([
      "bank_transfer",
      "card",
      "mobile_money",
      "cash",
      "other",
    ]),
    paymentDate: z.iso.date(),
    transactionReference: z.string().trim().min(1).max(300),
    note: z.string().trim().max(5000).transform((value) => value || null),
  }).safeParse({
    amount: formData.get("amount"),
    paymentMethod: formData.get("paymentMethod"),
    paymentDate: formData.get("paymentDate"),
    transactionReference: formData.get("transactionReference"),
    note: formData.get("note"),
  });
  if (!parsed.success) {
    return redirectToInvoices(
      request,
      parsed.error.issues[0]?.message ?? "Check the payment details."
    );
  }

  if (parsed.data.paymentDate > new Date().toISOString().slice(0, 10)) {
    return redirectToInvoices(request, "The payment date cannot be in the future.");
  }

  const fileValue = formData.get("receipt");
  let proof: {
    file: File;
    bytes: Uint8Array;
    contentType: AllowedContentType;
  } | null = null;
  if (fileValue instanceof File && fileValue.name) {
    if (!areInvoicePaymentProofsEnabled()) {
      return redirectToInvoices(
        request,
        "Receipt uploads are not enabled until the payment-proof migration is applied and verified."
      );
    }
    if (fileValue.size < 1 || fileValue.size > maxProofSize) {
      return redirectToInvoices(request, "Payment proof files must be between 1 byte and 4 MB.");
    }
    if (!isAllowedContentType(fileValue.type)) {
      return redirectToInvoices(request, "Only PDF, JPEG and PNG payment proof files are allowed.");
    }
    const bytes = new Uint8Array(await fileValue.arrayBuffer());
    if (!matchesMagicBytes(fileValue.type, bytes)) {
      return redirectToInvoices(request, "The payment proof file content does not match its file type.");
    }
    proof = {
      file: fileValue,
      bytes,
      contentType: fileValue.type,
    };
  } else if (fileValue instanceof File && fileValue.size > 0) {
    return redirectToInvoices(request, "Choose a valid payment proof file.");
  }

  const supabase = await createSupabaseServerClient();
  const [{ data: membership, error: membershipError }, { data: invoice, error: invoiceError }] =
    await Promise.all([
      supabase
        .from("client_users")
        .select("client_id")
        .eq("user_id", profile.id)
        .maybeSingle(),
      supabase
        .from("invoices")
        .select("id, client_id, currency, status, balance_due")
        .eq("id", parsedInvoiceId.data)
        .maybeSingle(),
    ]);
  if (membershipError) throw membershipError;
  if (invoiceError) throw invoiceError;
  if (!membership || !invoice || invoice.client_id !== membership.client_id) {
    return redirectToInvoices(request, "The invoice could not be found for your account.");
  }
  if (!["sent", "partial"].includes(invoice.status) || Number(invoice.balance_due) <= 0) {
    return redirectToInvoices(request, "This invoice is not available for a payment claim.");
  }
  if (parsed.data.amount > Number(invoice.balance_due)) {
    return redirectToInvoices(
      request,
      `The claim cannot exceed the unpaid balance of ${invoice.currency} ${Number(invoice.balance_due).toFixed(2)}.`
    );
  }

  const { data: claim, error: claimError } = await supabase
    .from("invoice_payment_claims")
    .insert({
      invoice_id: invoice.id,
      client_id: membership.client_id,
      submitted_by: profile.id,
      amount: parsed.data.amount,
      currency: invoice.currency,
      payment_method: parsed.data.paymentMethod,
      payment_date: parsed.data.paymentDate,
      transaction_reference: parsed.data.transactionReference,
      note: parsed.data.note,
      status: "pending",
    })
    .select("id")
    .single();
  if (claimError) throw claimError;

  if (proof) {
    const attachmentId = randomUUID();
    const storagePath = `${claim.id}/${attachmentId}`;
    const contentType = proof.contentType;
    const admin = createSupabaseAdminClient();
    const { error: uploadError } = await admin.storage
      .from(bucketName)
      .upload(storagePath, proof.bytes, {
        contentType,
        upsert: false,
      });

    if (uploadError) {
      await removeClaimAfterUploadFailure(claim.id, storagePath);
      return redirectToInvoices(request, "The payment proof could not be uploaded. Your claim was not submitted.");
    }

    const { error: attachmentError } = await admin
      .from("invoice_payment_claim_attachments")
      .insert({
        id: attachmentId,
        claim_id: claim.id,
        uploaded_by: profile.id,
        storage_path: storagePath,
        original_filename: safeFilename(proof.file.name, contentType),
        content_type: contentType,
        size_bytes: proof.file.size,
      });
    if (attachmentError) {
      await removeClaimAfterUploadFailure(claim.id, storagePath);
      throw new Error(
        `Payment proof metadata could not be saved; the uploaded object and claim were removed: ${attachmentError.message}`
      );
    }
  }

  revalidatePath("/portal/invoices");
  revalidatePath("/finance/invoices");
  return redirectToInvoices(
    request,
    "Payment claim submitted. It is awaiting Finance approval.",
    true
  );
}
