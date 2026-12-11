import { NextRequest, NextResponse } from "next/server";
import { notFound } from "next/navigation";
import { requireActiveProfile } from "@/lib/auth/guards";
import { requireFinanceAccess } from "@/lib/finance/access";
import { recordAuditEvent } from "@/lib/auth/audit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const bucketName = "quozira-invoice-payment-proofs";
const attachmentIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ attachmentId: string }> }
) {
  const { attachmentId } = await params;
  if (!attachmentIdPattern.test(attachmentId)) notFound();

  const profile = await requireActiveProfile();
  const supabase =
    profile.role === "client"
      ? await createSupabaseServerClient()
      : (await requireFinanceAccess("full")).supabase;

  const { data: attachment, error } = await supabase
    .from("invoice_payment_claim_attachments")
    .select("storage_path, original_filename")
    .eq("id", attachmentId)
    .eq("upload_status", "ready")
    .maybeSingle();
  if (error) throw error;
  if (!attachment) notFound();

  const sessionClient = await createSupabaseServerClient();
  await recordAuditEvent(
    sessionClient,
    {
      actor_id: profile.id,
      action: "finance.payment_claim_proof_downloaded",
      entity_type: "invoice_payment_claim_attachment",
      entity_id: attachmentId,
    },
    createSupabaseAdminClient()
  );

  const { data: signedUrl, error: signingError } =
    await createSupabaseAdminClient().storage
      .from(bucketName)
      .createSignedUrl(attachment.storage_path, 60, {
        download: attachment.original_filename,
      });
  if (signingError) throw signingError;

  return NextResponse.redirect(signedUrl.signedUrl, {
    headers: {
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
