import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireActiveProfile, requireClientProfile, requireRole } from "@/lib/auth/guards";
import { recordAuditEvent } from "@/lib/auth/audit";
import { isPhase8Enabled } from "@/lib/phase8/availability";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ documentId: string }> }
) {
  if (!isPhase8Enabled()) {
    return NextResponse.json({ message: "Documents are not enabled." }, { status: 404 });
  }
  const profile = await requireActiveProfile();
  const { documentId } = await params;
  const parsed = z.uuid().safeParse(documentId);
  if (!parsed.success) {
    return NextResponse.json({ message: "Document not found." }, { status: 404 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: document, error } = await supabase
    .from("client_documents")
    .select("id,title,visibility")
    .eq("id", parsed.data)
    .maybeSingle();
  if (error) throw error;
  if (!document) {
    return NextResponse.json({ message: "Document not found." }, { status: 404 });
  }
  if (profile.role === "client" && document.visibility !== "client_visible") {
    return NextResponse.json({ message: "Document not found." }, { status: 404 });
  }

  const { data: version, error: versionError } = await supabase
    .from("client_document_versions")
    .select("storage_path,original_filename")
    .eq("document_id", document.id)
    .order("version_number", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (versionError) throw versionError;
  if (!version) {
    return NextResponse.json({ message: "Document file not found." }, { status: 404 });
  }

  if (profile.role !== "client") {
    await requireRole(["super_admin", "admin", "manager", "employee"]);
  } else {
    await requireClientProfile();
  }

  const adminClient = createSupabaseAdminClient();
  await recordAuditEvent(
    supabase,
    {
      actor_id: profile.id,
      action: "client_document.downloaded",
      entity_type: "client_document",
      entity_id: document.id,
      new_data: { visibility: document.visibility },
    },
    adminClient
  );
  const { data: signed, error: signingError } = await adminClient.storage
    .from("quozira-client-documents")
    .createSignedUrl(version.storage_path, 60);
  if (signingError) throw signingError;
  return NextResponse.redirect(signed.signedUrl, {
    headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" },
  });
}
