import { NextRequest, NextResponse } from "next/server";
import { requireActiveProfile, requireClientProfile, requireRole } from "@/lib/auth/guards";
import { recordAuditEvent } from "@/lib/auth/audit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { areTicketAttachmentsEnabled } from "@/lib/phase5/availability";

const bucketName = "quozira-ticket-attachments";
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function requireTicketActor() {
  const profile = await requireActiveProfile();
  if (profile.role === "client") {
    return requireClientProfile();
  }
  return requireRole(["super_admin", "admin", "manager", "employee"]);
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ attachmentId: string }> }
) {
  if (!areTicketAttachmentsEnabled()) {
    return NextResponse.json(
      { message: "Ticket attachments are not enabled in this environment." },
      { status: 503, headers: { "cache-control": "no-store" } }
    );
  }

  const actor = await requireTicketActor();
  const { attachmentId } = await params;
  if (!uuidPattern.test(attachmentId)) {
    return NextResponse.json(
      { message: "Attachment not found." },
      { status: 404, headers: { "cache-control": "no-store" } }
    );
  }

  const adminClient = createSupabaseAdminClient();
  const { data: attachment, error: attachmentError } = await adminClient
    .from("ticket_attachments")
    .select("ticket_id, storage_path, original_filename, is_internal")
    .eq("id", attachmentId)
    .maybeSingle();

  if (attachmentError) throw attachmentError;
  if (!attachment || (actor.role === "client" && attachment.is_internal)) {
    return NextResponse.json(
      { message: "Attachment not found." },
      { status: 404, headers: { "cache-control": "no-store" } }
    );
  }

  const sessionClient = await createSupabaseServerClient();
  const { data: ticket, error: ticketError } = await sessionClient
    .from("tickets")
    .select("id")
    .eq("id", attachment.ticket_id)
    .maybeSingle();

  if (ticketError) throw ticketError;
  if (!ticket) {
    return NextResponse.json(
      { message: "Attachment not found." },
      { status: 404, headers: { "cache-control": "no-store" } }
    );
  }

  await recordAuditEvent(
    sessionClient,
    {
      actor_id: actor.id,
      action: "support_ticket.attachment_downloaded",
      entity_type: "ticket_attachment",
      entity_id: attachmentId,
      new_data: { ticket_id: attachment.ticket_id },
    },
    adminClient
  );

  const { data: signedUrl, error: signingError } = await adminClient.storage
    .from(bucketName)
    .createSignedUrl(attachment.storage_path, 60, {
      download: attachment.original_filename,
    });

  if (signingError) throw signingError;
  return NextResponse.redirect(signedUrl.signedUrl, {
    headers: {
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
    },
  });
}
