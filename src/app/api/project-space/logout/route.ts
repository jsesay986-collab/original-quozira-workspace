import { NextRequest, NextResponse } from "next/server";
import { isClientProjectSpaceEnabled } from "@/lib/project-space/availability";
import {
  getProjectSpaceSession,
  projectSpaceCookieName,
  sameOriginPost,
} from "@/lib/project-space/security";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: NextRequest) {
  if (!isClientProjectSpaceEnabled()) {
    return NextResponse.json({ message: "Project spaces are not enabled." }, { status: 404 });
  }
  if (!sameOriginPost(request)) {
    return NextResponse.json({ message: "Request origin was not accepted." }, { status: 403 });
  }
  const session = await getProjectSpaceSession();
  if (session) {
    const { error } = await createSupabaseAdminClient().rpc(
      "project_space_revoke_session",
      { target_session_hash: session.sessionHash }
    );
    if (error) throw error;
  }
  const response = NextResponse.redirect(new URL("/project-access", request.url), {
    status: 303,
    headers: {
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
    },
  });
  response.cookies.set(projectSpaceCookieName, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    expires: new Date(0),
    maxAge: 0,
  });
  return response;
}
