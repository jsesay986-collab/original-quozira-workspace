import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/supabase/database.types";
import { getSupabaseServerConfig } from "@/lib/supabase/server-config";

const protectedPrefixes = [
  "/admin",
  "/finance",
  "/portal",
  "/mfa",
  "/notifications",
  "/reset-password",
  "/accept-invite",
];
const cacheHeaders = ["cache-control", "expires", "pragma"];
const invalidSessionCodes = new Set([
  "refresh_token_not_found",
  "refresh_token_already_used",
  "session_expired",
]);

function isProtectedPath(pathname: string) {
  return protectedPrefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function preserveSessionHeaders(
  source: NextResponse,
  destination: NextResponse
) {
  for (const cookie of source.cookies.getAll()) {
    destination.cookies.set(cookie);
  }

  for (const name of cacheHeaders) {
    const value = source.headers.get(name);

    if (value) {
      destination.headers.set(name, value);
    }
  }
}

function isInvalidSessionError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "AuthApiError" &&
    "code" in error &&
    typeof error.code === "string" &&
    invalidSessionCodes.has(error.code)
  );
}

function redirectToLogin(request: NextRequest, sessionResponse: NextResponse) {
  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set(
    "next",
    `${request.nextUrl.pathname}${request.nextUrl.search}`
  );

  const response = NextResponse.redirect(loginUrl);
  preserveSessionHeaders(sessionResponse, response);
  return response;
}

export async function proxy(request: NextRequest) {
  if (!isProtectedPath(request.nextUrl.pathname)) {
    return NextResponse.next({ request });
  }

  const { url, publishableKey } = getSupabaseServerConfig();
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }

        supabaseResponse = NextResponse.next({ request });

        for (const { name, value, options } of cookiesToSet) {
          supabaseResponse.cookies.set(name, value, options);
        }

        for (const [name, value] of Object.entries(headers)) {
          supabaseResponse.headers.set(name, value);
        }
      },
    },
  });

  const { data: claimsData, error } = await supabase.auth.getClaims();

  if (error && !isInvalidSessionError(error)) {
    throw error;
  }

  const claims = claimsData?.claims;

  if (error || !claims?.sub) {
    return redirectToLogin(request, supabaseResponse);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/finance/:path*",
    "/portal/:path*",
    "/mfa/:path*",
    "/notifications/:path*",
    "/reset-password/:path*",
    "/accept-invite/:path*",
  ],
};
