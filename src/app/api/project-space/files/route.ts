import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { isClientProjectSpaceEnabled } from "@/lib/project-space/availability";
import {
  isProjectSpaceFileType,
  matchesProjectSpaceFileBytes,
  projectSpaceFileBucket,
  projectSpaceFileLimit,
  safeProjectSpaceFilename,
} from "@/lib/project-space/files";
import { readBoundedProjectSpaceMultipart } from "@/lib/project-space/http";
import { getProjectSpaceSession, sameOriginPost } from "@/lib/project-space/security";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const uuidSchema = z.uuid();

export async function POST(request: NextRequest) {
  if (!isClientProjectSpaceEnabled()) {
    return NextResponse.json({ message: "Project spaces are not enabled." }, { status: 404 });
  }
  if (!sameOriginPost(request)) {
    return NextResponse.json({ message: "Request origin was not accepted." }, { status: 403 });
  }

  const formData = await readBoundedProjectSpaceMultipart(
    request,
    projectSpaceFileLimit + 65536
  );
  if (!formData) {
    return NextResponse.json(
      { message: "The upload request is too large or invalid." },
      { status: 413, headers: { "cache-control": "no-store" } }
    );
  }
  const projectId = formData.get("projectId");
  const file = formData.get("attachment");
  if (typeof projectId !== "string" || !uuidSchema.safeParse(projectId).success) {
    return NextResponse.json({ message: "Choose a valid project." }, { status: 400 });
  }
  if (!(file instanceof File) || file.size < 1 || file.size > projectSpaceFileLimit) {
    return NextResponse.json(
      { message: "Files must be between 1 byte and 5 MB." },
      { status: 400 }
    );
  }
  if (!isProjectSpaceFileType(file.type)) {
    return NextResponse.json(
      { message: "Only PDF, JPEG, and PNG files are allowed." },
      { status: 400 }
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!matchesProjectSpaceFileBytes(file.type, bytes)) {
    return NextResponse.json(
      { message: "The file content does not match its declared type." },
      { status: 400 }
    );
  }

  const session = await getProjectSpaceSession();
  let uploadedBySessionId: string | null = null;
  let uploadedByStaffId: string | null = null;
  if (session) {
    if (session.projectId !== projectId) {
      return NextResponse.json({ message: "Project not found." }, { status: 404 });
    }
    uploadedBySessionId = session.sessionId;
  } else {
    const actor = await requireRole(["super_admin", "admin", "manager"]);
    const sessionClient = await createSupabaseServerClient();
    const [projectResult, accessResult] = await Promise.all([
      sessionClient
        .from("projects")
        .select("id")
        .eq("id", projectId)
        .maybeSingle(),
      sessionClient.rpc("can_manage_project", {
        target_project_id: projectId,
      }),
    ]);
    if (projectResult.error) throw projectResult.error;
    if (accessResult.error) throw accessResult.error;
    if (!projectResult.data || !accessResult.data) {
      return NextResponse.json({ message: "Project not found." }, { status: 404 });
    }
    uploadedByStaffId = actor.id;
  }

  const adminClient = createSupabaseAdminClient();
  const fileId = randomUUID();
  const storagePath = `${projectId}/${fileId}`;
  const uploadResult = await adminClient.storage
    .from(projectSpaceFileBucket)
    .upload(storagePath, bytes, {
      contentType: file.type,
      upsert: false,
    });
  if (uploadResult.error) throw uploadResult.error;

  const originalFilename = safeProjectSpaceFilename(file.name, file.type);
  const metadataResult = await adminClient.from("project_space_files").insert({
    id: fileId,
    project_id: projectId,
    storage_path: storagePath,
    original_filename: originalFilename,
    content_type: file.type,
    size_bytes: file.size,
    uploaded_by_session_id: uploadedBySessionId,
    uploaded_by_staff_id: uploadedByStaffId,
  });
  if (metadataResult.error) {
    const cleanup = await adminClient.storage
      .from(projectSpaceFileBucket)
      .remove([storagePath]);
    if (cleanup.error) {
      throw new Error(
        `File metadata could not be saved (${metadataResult.error.message}); private storage cleanup also failed (${cleanup.error.message}).`
      );
    }
    throw metadataResult.error;
  }

  const auditResult = await adminClient.from("project_space_audit_events").insert({
    project_id: projectId,
    actor_staff_id: uploadedByStaffId,
    actor_session_id: uploadedBySessionId,
    action: "project_file_uploaded",
    entity_type: "project_space_file",
    entity_id: fileId,
    new_data: {
      original_filename: originalFilename,
      content_type: file.type,
      size_bytes: file.size,
    },
  });
  if (auditResult.error) {
    const metadataCleanup = await adminClient
      .from("project_space_files")
      .delete()
      .eq("id", fileId);
    const storageCleanup = await adminClient.storage
      .from(projectSpaceFileBucket)
      .remove([storagePath]);
    if (metadataCleanup.error || storageCleanup.error) {
      throw new Error(
        `File audit failed (${auditResult.error.message}); cleanup failed: ${metadataCleanup.error?.message ?? storageCleanup.error?.message ?? "unknown error"}.`
      );
    }
    throw auditResult.error;
  }

  const destination = session
    ? "/project-space?upload=complete"
    : `/admin/projects/${projectId}/space?upload=complete`;
  return NextResponse.redirect(new URL(destination, request.url), {
    status: 303,
    headers: {
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
    },
  });
}
