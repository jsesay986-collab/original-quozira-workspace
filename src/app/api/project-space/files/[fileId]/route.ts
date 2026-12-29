import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { isClientProjectSpaceEnabled } from "@/lib/project-space/availability";
import { projectSpaceFileBucket } from "@/lib/project-space/files";
import { getProjectSpaceSession } from "@/lib/project-space/security";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ fileId: string }> }
) {
  if (!isClientProjectSpaceEnabled()) {
    return NextResponse.json({ message: "Project spaces are not enabled." }, { status: 404 });
  }
  const { fileId } = await params;
  const parsedId = z.uuid().safeParse(fileId);
  if (!parsedId.success) {
    return NextResponse.json({ message: "File not found." }, { status: 404 });
  }

  const session = await getProjectSpaceSession();
  let staffId: string | null = null;
  if (!session) {
    const actor = await requireRole(["super_admin", "admin", "manager"]);
    staffId = actor.id;
  }

  const adminClient = createSupabaseAdminClient();
  const { data: file, error: fileError } = await adminClient
    .from("project_space_files")
    .select("id, project_id, storage_path, original_filename")
    .eq("id", parsedId.data)
    .maybeSingle();
  if (fileError) throw fileError;
  if (!file || (session && session.projectId !== file.project_id)) {
    return NextResponse.json(
      { message: "File not found." },
      { status: 404, headers: { "cache-control": "no-store" } }
    );
  }

  if (!session) {
    const sessionClient = await createSupabaseServerClient();
    const [projectResult, accessResult] = await Promise.all([
      sessionClient
        .from("projects")
        .select("id")
        .eq("id", file.project_id)
        .maybeSingle(),
      sessionClient.rpc("can_manage_project", {
        target_project_id: file.project_id,
      }),
    ]);
    if (projectResult.error) throw projectResult.error;
    if (accessResult.error) throw accessResult.error;
    if (!projectResult.data || !accessResult.data) {
      return NextResponse.json(
        { message: "File not found." },
        { status: 404, headers: { "cache-control": "no-store" } }
      );
    }
  }

  const auditResult = await adminClient.from("project_space_audit_events").insert({
    project_id: file.project_id,
    actor_staff_id: staffId,
    actor_session_id: session?.sessionId ?? null,
    action: "project_file_downloaded",
    entity_type: "project_space_file",
    entity_id: file.id,
  });
  if (auditResult.error) throw auditResult.error;

  const { data: signedUrl, error: signError } = await adminClient.storage
    .from(projectSpaceFileBucket)
    .createSignedUrl(file.storage_path, 60, {
      download: file.original_filename,
    });
  if (signError) throw signError;
  return NextResponse.redirect(signedUrl.signedUrl, {
    headers: {
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
