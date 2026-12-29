import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isClientProjectSpaceEnabled } from "@/lib/project-space/availability";
import { readBoundedProjectSpaceForm } from "@/lib/project-space/http";
import { getProjectSpaceSession, sameOriginPost } from "@/lib/project-space/security";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: NextRequest) {
  if (!isClientProjectSpaceEnabled()) {
    return NextResponse.json({ message: "Project spaces are not enabled." }, { status: 404 });
  }
  if (!sameOriginPost(request)) {
    return NextResponse.json({ message: "Request origin was not accepted." }, { status: 403 });
  }
  const session = await getProjectSpaceSession();
  if (!session) {
    return NextResponse.redirect(new URL("/project-access", request.url), {
      status: 303,
      headers: { "cache-control": "no-store" },
    });
  }

  const formData = await readBoundedProjectSpaceForm(request, 2048);
  if (!formData) {
    return NextResponse.json({ message: "Request body is too large or invalid." }, { status: 413 });
  }
  const parsed = z.object({
    stageId: z.uuid(),
    approverName: z.string().trim().min(1).max(120),
  }).safeParse({
    stageId: formData.get("stageId"),
    approverName: formData.get("approverName"),
  });
  if (!parsed.success) {
    return NextResponse.redirect(new URL("/project-space?approval=invalid", request.url), {
      status: 303,
      headers: { "cache-control": "no-store" },
    });
  }

  const { data: approved, error } = await createSupabaseAdminClient().rpc(
    "project_space_approve_stage",
    {
      target_session_hash: session.sessionHash,
      target_stage_id: parsed.data.stageId,
      target_approver_name: parsed.data.approverName,
    }
  );
  if (error) throw error;
  return NextResponse.redirect(
    new URL(
      approved ? "/project-space?approval=complete" : "/project-space?approval=unavailable",
      request.url
    ),
    { status: 303, headers: { "cache-control": "no-store" } }
  );
}
