import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/supabase/database.types";
import { MOBILE_APP_USER_AGENT_MARKER } from "@/lib/mobile/constants";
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

function redirectToAuthUnavailable(
  request: NextRequest,
  sessionResponse: NextResponse
) {
  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("error", "auth-unavailable");
  const response = NextResponse.redirect(loginUrl);
  preserveSessionHeaders(sessionResponse, response);
  return response;
}

function logProxyAuthFailure(stage: string, error: unknown, guidance: string) {
  const details: { name?: string; code?: string } = {};
  if (typeof error === "object" && error !== null) {
    if ("name" in error && typeof error.name === "string") {
      details.name = error.name;
    }
    if ("code" in error && typeof error.code === "string") {
      details.code = error.code;
    }
  }

  console.error(
    `Protected-route authentication ${stage} failed. ${guidance}`,
    details
  );
}

export async function proxy(request: NextRequest) {
  if (!isProtectedPath(request.nextUrl.pathname)) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  let supabase: ReturnType<typeof createServerClient<Database>>;
  try {
    const { url, publishableKey } = getSupabaseServerConfig();
    supabase = createServerClient<Database>(url, publishableKey, {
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
  } catch (error) {
    logProxyAuthFailure(
      "client setup",
      error,
      "Verify SUPABASE_URL or NEXT_PUBLIC_SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY."
    );
    return redirectToAuthUnavailable(request, supabaseResponse);
  }

  let claimsResult: Awaited<ReturnType<typeof supabase.auth.getClaims>>;
  try {
    claimsResult = await supabase.auth.getClaims();
  } catch (cause) {
    logProxyAuthFailure("claim lookup", cause, "Check Supabase service health.");
    return redirectToAuthUnavailable(request, supabaseResponse);
  }
  const { data: claimsData, error } = claimsResult;

  if (error && !isInvalidSessionError(error)) {
    logProxyAuthFailure("claim lookup", error, "Check Supabase service health.");
    return redirectToAuthUnavailable(request, supabaseResponse);
  }

  const claims = claimsData?.claims;

  if (error || !claims?.sub) {
    return redirectToLogin(request, supabaseResponse);
  }

  const isMobileAppRequest = (
    request.headers.get("user-agent") ?? ""
  ).includes(MOBILE_APP_USER_AGENT_MARKER);
  const isAuthenticationRecoveryPath = [
    "/reset-password",
    "/accept-invite",
  ].some(
    (prefix) =>
      request.nextUrl.pathname === prefix ||
      request.nextUrl.pathname.startsWith(`${prefix}/`)
  );

  if (isMobileAppRequest && !isAuthenticationRecoveryPath) {
    try {
      const { data: mobileSessionValid, error: mobileSessionError } =
        await supabase.rpc("is_mobile_auth_session_valid");

      if (mobileSessionError) {
        logProxyAuthFailure(
          "mobile session validation",
          mobileSessionError,
          "Check the mobile auth sessions migration and Supabase service health."
        );
        return redirectToAuthUnavailable(request, supabaseResponse);
      }

      if (!mobileSessionValid) {
        return redirectToLogin(request, supabaseResponse);
      }
    } catch (cause) {
      logProxyAuthFailure(
        "mobile session validation",
        cause,
        "Check the mobile auth sessions migration and Supabase service health."
      );
      return redirectToAuthUnavailable(request, supabaseResponse);
    }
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
