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

  const formData = await readBoundedProjectSpaceForm(request, 12000);
  if (!formData) {
    return NextResponse.json({ message: "Request body is too large or invalid." }, { status: 413 });
  }
  const parsed = z.object({
    threadId: z.uuid(),
    body: z.string().trim().min(1).max(8000),
  }).safeParse({
    threadId: formData.get("threadId"),
    body: formData.get("body"),
  });
  if (!parsed.success) {
    return NextResponse.redirect(new URL("/project-space?invalid=1", request.url), {
      status: 303,
      headers: { "cache-control": "no-store" },
    });
  }

  const { error } = await createSupabaseAdminClient().rpc(
    "project_space_reply_to_thread",
    {
      target_session_hash: session.sessionHash,
      target_thread_id: parsed.data.threadId,
      target_body: parsed.data.body,
    }
  );
  if (error) throw error;
  return NextResponse.redirect(new URL("/project-space?sent=1", request.url), {
    status: 303,
    headers: { "cache-control": "no-store" },
  });
}
