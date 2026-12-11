"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { isPhase8Enabled } from "@/lib/phase8/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type DocumentActionState = {
  message?: string;
  success?: boolean;
};

type DocumentContentType =
  | "application/pdf"
  | "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  | "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  | "image/jpeg"
  | "image/png";

function isDocumentContentType(value: string): value is DocumentContentType {
  return (
    value === "application/pdf" ||
    value ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    value ===
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    value === "image/jpeg" ||
    value === "image/png"
  );
}

function hasDocumentMagicBytes(bytes: Uint8Array, contentType: DocumentContentType): boolean {
  const startsWith = (signature: number[]) =>
    signature.every((byte, index) => bytes[index] === byte);

  if (contentType === "application/pdf") {
    return startsWith([0x25, 0x50, 0x44, 0x46, 0x2d]);
  }
  if (contentType === "image/jpeg") {
    return startsWith([0xff, 0xd8, 0xff]);
  }
  if (contentType === "image/png") {
    return startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  }
  return startsWith([0x50, 0x4b, 0x03, 0x04]);
}

function hasMatchingDocumentExtension(
  filename: string,
  contentType: DocumentContentType
): boolean {
  const extension = filename.toLowerCase().split(".").pop();
  if (contentType === "application/pdf") return extension === "pdf";
  if (contentType === "image/jpeg") return extension === "jpg" || extension === "jpeg";
  if (contentType === "image/png") return extension === "png";
  if (
    contentType ===
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) return extension === "docx";
  return extension === "xlsx";
}

export async function uploadDocument(
  _previousState: DocumentActionState,
  formData: FormData
): Promise<DocumentActionState> {
  if (!isPhase8Enabled()) {
    return { message: "Phase 8 documents are not enabled." };
  }
  const profile = await requireRole(["super_admin", "admin", "manager", "employee"]);
  const title = z.string().trim().min(1).max(200).safeParse(formData.get("title"));
  const category = z.enum(["contract", "proposal", "report", "deliverable", "evidence", "other"]).safeParse(formData.get("category"));
  const clientId = z.uuid().safeParse(formData.get("clientId"));
  const projectValue = formData.get("projectId");
  const projectId = typeof projectValue === "string" && projectValue
    ? z.uuid().safeParse(projectValue)
    : null;

  if (!title.success || !category.success || !clientId.success) {
    return { message: "Enter a title, category, and client." };
  }
  if (projectId && !projectId.success) {
    return { message: "Choose a valid project." };
  }

  const file = formData.get("document");
  if (!(file instanceof File) || file.size < 1 || file.size > 10 * 1024 * 1024) {
    return { message: "Documents must be between 1 byte and 10 MB." };
  }

  if (!isDocumentContentType(file.type)) {
    return { message: "Only PDF, DOCX, XLSX, JPEG, and PNG documents are allowed." };
  }

  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();
  const documentId = crypto.randomUUID();
  const versionId = crypto.randomUUID();
  const storagePath = `${clientId.data}/${documentId}/${versionId}`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (
    !hasMatchingDocumentExtension(file.name, file.type) ||
    !hasDocumentMagicBytes(bytes, file.type)
  ) {
    return { message: "The file contents do not match the selected document type." };
  }

  const { data: document, error: documentError } = await supabase
    .from("client_documents")
    .insert({
      id: documentId,
      client_id: clientId.data,
      project_id: projectId?.data ?? null,
      title: title.data,
      category: category.data,
      visibility: formData.get("clientVisible") === "on" ? "client_visible" : "internal",
      uploaded_by: profile.id,
    })
    .select("id")
    .single();
  if (documentError) throw documentError;

  const { error: uploadError } = await adminClient.storage
    .from("quozira-client-documents")
    .upload(storagePath, bytes, { contentType: file.type, upsert: false });
  if (uploadError) {
    await supabase
      .from("client_documents")
      .delete()
      .eq("id", documentId);
    throw uploadError;
  }

  const { error: versionError } = await adminClient
    .from("client_document_versions")
    .insert({
      id: versionId,
      document_id: document.id,
      version_number: 1,
      storage_path: storagePath,
      original_filename: file.name.trim().slice(0, 255),
      content_type: file.type,
      size_bytes: file.size,
      uploaded_by: profile.id,
    });
  if (versionError) {
    await adminClient.storage.from("quozira-client-documents").remove([storagePath]);
    await supabase
      .from("client_documents")
      .delete()
      .eq("id", documentId);
    throw versionError;
  }

  revalidatePath("/admin/documents");
  revalidatePath("/portal/documents");
  return { message: "Document uploaded.", success: true };
}
