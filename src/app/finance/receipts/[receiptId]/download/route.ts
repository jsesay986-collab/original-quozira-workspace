import { NextRequest, NextResponse } from "next/server";
import { requireActiveProfile, requireAuthenticatedUser } from "@/lib/auth/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const bucketName = "quozira-finance-receipts";
const receiptIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ receiptId: string }> }
) {
  const { receiptId } = await params;

  if (!receiptIdPattern.test(receiptId)) {
    return NextResponse.json({ error: "Receipt not found." }, { status: 404 });
  }

  const { supabase } = await requireAuthenticatedUser();
  const profile = await requireActiveProfile();

  if (profile.role === "client") {
    return NextResponse.json({ error: "Receipt not found." }, { status: 404 });
  }

  const { data: assurance, error: assuranceError } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (assuranceError) {
    throw assuranceError;
  }

  if (assurance.currentLevel !== "aal2") {
    const mfaUrl = new URL("/mfa", request.url);
    mfaUrl.searchParams.set("next", "/finance");
    return NextResponse.redirect(mfaUrl);
  }

  const { data: allowed, error: auditError } = await supabase.rpc(
    "log_finance_receipt_download",
    { receipt_id: receiptId }
  );

  if (auditError) {
    if (auditError.message === "A staff profile is required to request a receipt") {
      return NextResponse.json({ error: "Receipt not found." }, { status: 404 });
    }

    throw auditError;
  }

  if (!allowed) {
    return NextResponse.json(
      { error: "Finance access is required to download this receipt." },
      { status: 403, headers: { "cache-control": "no-store" } }
    );
  }

  const { data: receipt, error: receiptError } = await supabase
    .from("finance_receipts")
    .select("storage_path, original_filename")
    .eq("id", receiptId)
    .eq("upload_status", "ready")
    .maybeSingle();

  if (receiptError) {
    throw receiptError;
  }

  if (!receipt) {
    return NextResponse.json({ error: "Receipt not found." }, { status: 404 });
  }

  const storageClient = createSupabaseAdminClient();
  const { data: signedUrl, error: signingError } = await storageClient.storage
    .from(bucketName)
    .createSignedUrl(receipt.storage_path, 60, {
      download: receipt.original_filename,
    });

  if (signingError) {
    throw signingError;
  }

  return NextResponse.redirect(signedUrl.signedUrl, {
    headers: { "cache-control": "no-store" },
  });
}
