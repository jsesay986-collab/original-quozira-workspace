import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireFinanceAccess } from "@/lib/finance/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";

const bucketName = "quozira-finance-receipts";
const maxReceiptSize = 5 * 1024 * 1024;
const allowedTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

function redirectWithMessage(
  request: NextRequest,
  message: string,
  kind: "success" | "error"
) {
  const url = new URL("/finance/expenses", request.url);
  url.searchParams.set("message", message);
  url.searchParams.set("kind", kind);
  return NextResponse.redirect(url, 303);
}

function isAllowedContentType(
  contentType: string
): contentType is "application/pdf" | "image/jpeg" | "image/png" {
  return allowedTypes.has(contentType);
}

function matchesMagicBytes(contentType: string, bytes: Uint8Array) {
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

function safeFilename(filename: string, contentType: string) {
  const extension =
    contentType === "application/pdf"
      ? ".pdf"
      : contentType === "image/jpeg"
        ? ".jpg"
        : ".png";
  const basename = filename.split(/[\\/]/).pop() ?? "receipt";
  const cleaned = basename
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>:"|?*]/g, "_")
    .trim()
    .slice(0, 250);
  const name = cleaned.replace(/\.[^.]*$/, "").trim();
  return `${name || "receipt"}${extension}`;
}

export async function GET(request: NextRequest) {
  const url = new URL("/finance/expenses", request.url);
  url.searchParams.set(
    "message",
    "Receipt uploads must be started from an expense. Open the expense and use Add receipt."
  );
  url.searchParams.set("kind", "error");
  return NextResponse.redirect(url, 303);
}

async function setReceiptFailed(
  supabase: SupabaseClient<Database>,
  receiptId: string
) {
  const { data, error } = await supabase
    .from("finance_receipts")
    .update({ upload_status: "failed" })
    .eq("id", receiptId)
    .eq("upload_status", "pending")
    .select("id")
    .maybeSingle();

  if (error) {
    throw new Error(`Could not mark the receipt upload as failed: ${error.message}`);
  }

  if (!data) {
    throw new Error("The pending receipt could not be marked as failed.");
  }
}

export async function POST(request: NextRequest) {
  const { supabase } = await requireFinanceAccess("full");
  const contentLength = Number(request.headers.get("content-length"));

  if (
    Number.isFinite(contentLength) &&
    contentLength > maxReceiptSize + 64 * 1024
  ) {
    return redirectWithMessage(
      request,
      "The upload request exceeds the 5 MB receipt limit.",
      "error"
    );
  }

  const formData = await request.formData();
  const expenseIdValue = formData.get("expenseId");
  const fileValue = formData.get("receipt");

  if (
    typeof expenseIdValue !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      expenseIdValue
    ) ||
    !(fileValue instanceof File)
  ) {
    return redirectWithMessage(request, "Choose an expense and a receipt file.", "error");
  }

  if (fileValue.size < 1 || fileValue.size > maxReceiptSize) {
    return redirectWithMessage(request, "Receipt files must be between 1 byte and 5 MB.", "error");
  }

  if (!isAllowedContentType(fileValue.type)) {
    return redirectWithMessage(request, "Only PDF, JPEG and PNG receipts are allowed.", "error");
  }

  const bytes = new Uint8Array(await fileValue.arrayBuffer());

  if (!matchesMagicBytes(fileValue.type, bytes)) {
    return redirectWithMessage(request, "The file content does not match its allowed type.", "error");
  }

  const { data: expense, error: expenseError } = await supabase
    .from("expenses")
    .select("id, status")
    .eq("id", expenseIdValue)
    .maybeSingle();

  if (expenseError) {
    throw new Error(
      `Could not verify the expense before receipt upload: ${expenseError.message}`
    );
  }

  if (!expense || expense.status !== "active") {
    return redirectWithMessage(request, "The active expense was not found.", "error");
  }

  const { data: existingReceipts, error: receiptLookupError } = await supabase
    .from("finance_receipts")
    .select("id, upload_status, is_current")
    .eq("expense_id", expenseIdValue);

  if (receiptLookupError) {
    throw new Error(
      `Could not check existing receipts before upload: ${receiptLookupError.message}`
    );
  }

  if (existingReceipts.some((receipt) => receipt.is_current)) {
    return redirectWithMessage(
      request,
      "This expense already has a current receipt. Receipt replacement is not available in this version.",
      "error"
    );
  }

  if (existingReceipts.some((receipt) => receipt.upload_status === "pending")) {
    return redirectWithMessage(
      request,
      "A receipt upload is already pending for this expense. Review it before retrying.",
      "error"
    );
  }

  const receiptId = randomUUID();
  const storagePath = receiptId;
  const contentType = fileValue.type;
  const { error: metadataError } = await supabase.from("finance_receipts").insert({
    id: receiptId,
    expense_id: expenseIdValue,
    storage_path: storagePath,
    content_type: contentType,
    size_bytes: fileValue.size,
    original_filename: safeFilename(fileValue.name, contentType),
  });

  if (metadataError) {
    return redirectWithMessage(
      request,
      "Receipt upload is unavailable until the finance receipt migration and permissions are applied and verified.",
      "error"
    );
  }

  const storageClient = createSupabaseAdminClient();
  const { error: storageError } = await storageClient.storage
    .from(bucketName)
    .upload(storagePath, bytes, {
      contentType,
      upsert: false,
    });

  if (storageError) {
    await setReceiptFailed(supabase, receiptId);
    return redirectWithMessage(
      request,
      "Storage did not accept the receipt; its metadata is marked failed and can be reviewed.",
      "error"
    );
  }

  const { data: activatedReceipt, error: activationError } = await supabase
    .from("finance_receipts")
    .update({ upload_status: "ready", is_current: true })
    .eq("id", receiptId)
    .eq("upload_status", "pending")
    .select("id")
    .maybeSingle();

  if (!activationError && activatedReceipt) {
    return redirectWithMessage(request, "Receipt uploaded securely.", "success");
  }

  const { data: currentReceipt, error: currentReceiptError } = await supabase
    .from("finance_receipts")
    .select("upload_status, is_current")
    .eq("id", receiptId)
    .maybeSingle();

  if (currentReceiptError) {
    throw new Error(
      `Receipt activation was uncertain and its state could not be checked: ${currentReceiptError.message}`
    );
  }

  if (
    currentReceipt?.upload_status === "ready" &&
    currentReceipt.is_current
  ) {
    return redirectWithMessage(request, "Receipt uploaded securely.", "success");
  }

  if (!currentReceipt) {
    throw new Error(
      `Receipt activation could not be confirmed: ${activationError?.message ?? "the receipt row was not returned"}`
    );
  }

  const { error: cleanupError } = await storageClient.storage
    .from(bucketName)
    .remove([storagePath]);

  if (cleanupError) {
    throw new Error(
      `Receipt activation failed and its private object could not be cleaned up: ${cleanupError.message}`
    );
  }

  if (currentReceipt?.upload_status === "pending") {
    await setReceiptFailed(supabase, receiptId);
  }

  if (activationError) {
    throw new Error(
      `Receipt activation failed; the object was removed and the receipt metadata was marked failed: ${activationError.message}`
    );
  }

  return redirectWithMessage(
    request,
    "Receipt could not be activated; the uploaded object was removed.",
    "error"
  );
}
