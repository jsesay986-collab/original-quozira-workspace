import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isClientProjectSpaceEnabled } from "@/lib/project-space/availability";
import { readBoundedProjectSpaceForm } from "@/lib/project-space/http";
import {
  createProjectSpaceSessionToken,
  getProjectSpaceRateLimitHash,
  hashProjectSpaceCode,
  isValidProjectSpaceCode,
  projectSpaceCookieName,
  projectSpaceCookieOptions,
  projectSpaceSessionSeconds,
  sameOriginPost,
} from "@/lib/project-space/security";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const codeSchema = z.string().trim().max(64);

function accessFailure(request: NextRequest) {
  return NextResponse.redirect(
    new URL("/project-access?invalid=1", request.url),
    {
      status: 303,
      headers: {
        "cache-control": "no-store",
        "referrer-policy": "no-referrer",
        "x-robots-tag": "noindex, nofollow",
      },
    }
  );
}

export async function POST(request: NextRequest) {
  if (!isClientProjectSpaceEnabled()) {
    return NextResponse.json(
      { message: "Project spaces are not enabled." },
      { status: 404, headers: { "cache-control": "no-store" } }
    );
  }
  if (!sameOriginPost(request)) return accessFailure(request);

  const formData = await readBoundedProjectSpaceForm(request, 1024);
  const parsedCode = codeSchema.safeParse(formData?.get("code"));
  if (!parsedCode.success || !isValidProjectSpaceCode(parsedCode.data)) {
    return accessFailure(request);
  }

  const { token, tokenHash } = createProjectSpaceSessionToken();
  const { data, error } = await createSupabaseAdminClient().rpc(
    "project_space_exchange_code",
    {
      target_code_hash: hashProjectSpaceCode(parsedCode.data),
      target_rate_key_hash: await getProjectSpaceRateLimitHash(),
      target_session_hash: tokenHash,
      target_session_seconds: projectSpaceSessionSeconds,
    }
  );
  if (error) throw error;

  const session = data[0];
  if (!session) return accessFailure(request);

  const response = NextResponse.redirect(
    new URL("/project-space", request.url),
    {
      status: 303,
      headers: {
        "cache-control": "no-store",
        "referrer-policy": "no-referrer",
        "x-robots-tag": "noindex, nofollow",
      },
    }
  );
  response.cookies.set(
    projectSpaceCookieName,
    token,
    projectSpaceCookieOptions(session.session_expires_at)
  );
  return response;
}
