import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireActiveProfile, requireClientProfile, requireRole } from "@/lib/auth/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { areTicketAttachmentsEnabled } from "@/lib/phase5/availability";

const bucketName = "quozira-ticket-attachments";
const maxAttachmentSize = 5 * 1024 * 1024;
type AttachmentContentType =
  | "application/pdf"
  | "image/jpeg"
  | "image/png";

function isAttachmentContentType(
  value: string
): value is AttachmentContentType {
  return (
    value === "application/pdf" ||
    value === "image/jpeg" ||
    value === "image/png"
  );
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function matchesMagicBytes(contentType: string, bytes: Uint8Array) {
  if (contentType === "application/pdf") {
    return new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-";
  }
  if (contentType === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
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
  const basename = filename.split(/[\\/]/).pop() ?? "attachment";
  const cleaned = basename
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>:"|?*]/g, "_")
    .trim()
    .slice(0, 250);
  return `${cleaned.replace(/\.[^.]*$/, "").trim() || "attachment"}${extension}`;
}

async function requireTicketActor() {
  const profile = await requireActiveProfile();
  if (profile.role === "client") {
    return requireClientProfile();
  }
  return requireRole(["super_admin", "admin", "manager", "employee"]);
}

export async function POST(request: NextRequest) {
  if (!areTicketAttachmentsEnabled()) {
    return NextResponse.json(
      { message: "Ticket attachments are not enabled in this environment." },
      { status: 503, headers: { "cache-control": "no-store" } }
    );
  }

  const actor = await requireTicketActor();
  const contentLength = Number(request.headers.get("content-length"));
  if (
    Number.isFinite(contentLength) &&
    contentLength > maxAttachmentSize + 64 * 1024
  ) {
    return NextResponse.json(
      { message: "The upload request exceeds the 5 MB attachment limit." },
      { status: 413, headers: { "cache-control": "no-store" } }
    );
  }

  const formData = await request.formData();
  const ticketId = formData.get("ticketId");
  const file = formData.get("attachment");
  if (typeof ticketId !== "string" || !uuidPattern.test(ticketId)) {
    return NextResponse.json(
      { message: "Choose a valid support ticket." },
      { status: 400, headers: { "cache-control": "no-store" } }
    );
  }
  if (!(file instanceof File) || file.size < 1 || file.size > maxAttachmentSize) {
    return NextResponse.json(
      { message: "Attachments must be between 1 byte and 5 MB." },
      { status: 400, headers: { "cache-control": "no-store" } }
    );
  }
  if (!isAttachmentContentType(file.type)) {
    return NextResponse.json(
      { message: "Only PDF, JPEG, and PNG attachments are allowed." },
      { status: 400, headers: { "cache-control": "no-store" } }
    );
  }
  const contentType = file.type;

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!matchesMagicBytes(contentType, bytes)) {
    return NextResponse.json(
      { message: "The file content does not match its declared type." },
      { status: 400, headers: { "cache-control": "no-store" } }
    );
  }

  const sessionClient = await createSupabaseServerClient();
  const { data: ticket, error: ticketError } = await sessionClient
    .from("tickets")
    .select("id")
    .eq("id", ticketId)
    .maybeSingle();

  if (ticketError) throw ticketError;
  if (!ticket) {
    return NextResponse.json(
      { message: "Support ticket not found." },
      { status: 404, headers: { "cache-control": "no-store" } }
    );
  }

  const isInternal =
    actor.role !== "client" && formData.get("isInternal") === "on";
  const id = randomUUID();
  const storagePath = `${ticketId}/${id}`;
  const adminClient = createSupabaseAdminClient();
  const { error: uploadError } = await adminClient.storage
    .from(bucketName)
    .upload(storagePath, bytes, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) throw uploadError;

  const { error: metadataError } = await adminClient
    .from("ticket_attachments")
    .insert({
      id,
      ticket_id: ticketId,
      uploaded_by: actor.id,
      storage_path: storagePath,
      original_filename: safeFilename(file.name, file.type),
      content_type: contentType,
      size_bytes: file.size,
      is_internal: isInternal,
    });

  if (metadataError) {
    const { error: cleanupError } = await adminClient.storage
      .from(bucketName)
      .remove([storagePath]);
    if (cleanupError) {
      throw new Error(
        `Attachment metadata could not be saved (${metadataError.message}), and its private file could not be removed (${cleanupError.message}).`
      );
    }
    throw metadataError;
  }

  return NextResponse.json(
    { message: "Attachment uploaded.", id },
    { status: 201, headers: { "cache-control": "no-store" } }
  );
}
