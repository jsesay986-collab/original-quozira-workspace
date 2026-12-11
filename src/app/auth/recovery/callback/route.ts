import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");

  if (!code) {
    return NextResponse.redirect(new URL("/auth/link-error", request.url));
  }

  const confirmUrl = new URL("/auth/recovery/confirm", request.url);
  confirmUrl.searchParams.set("code", code);
  return NextResponse.redirect(confirmUrl, {
    headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" },
  });
}
