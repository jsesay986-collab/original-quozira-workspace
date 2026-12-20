import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type AdminClient = ReturnType<typeof createSupabaseAdminClient>;

type PublicWidget = {
  id: string;
  public_id: string;
  workspace_id: string;
};

export type PublicWidgetAccess =
  | {
      ok: true;
      client: AdminClient;
      widget: PublicWidget;
      origin: string;
    }
  | {
      ok: false;
      status: 400 | 403 | 404 | 429;
      message: string;
    };

export function createWidgetCorsHeaders(origin: string): Headers {
  return new Headers({
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "Authorization, Content-Type",
    "access-control-max-age": "600",
    "cache-control": "no-store",
    vary: "Origin",
  });
}

export function widgetJsonResponse(
  body: unknown,
  status: number,
  origin?: string
): Response {
  const headers = origin
    ? createWidgetCorsHeaders(origin)
    : new Headers({ "cache-control": "no-store", vary: "Origin" });
  headers.set("content-type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(body), { status, headers });
}

export async function resolvePublicWidgetAccess(
  publicId: string,
  request: Request
): Promise<PublicWidgetAccess> {
  const originHeader = request.headers.get("origin");
  if (!originHeader) {
    return { ok: false, status: 403, message: "Website origin is required." };
  }

  let origin: URL;
  try {
    origin = new URL(originHeader);
  } catch {
    return { ok: false, status: 400, message: "Invalid website origin." };
  }
  const originHost = origin.hostname.toLowerCase();
  const localhostOrigin =
    origin.protocol === "http:" && originHost === "localhost";
  if (
    (origin.protocol !== "https:" && !localhostOrigin) ||
    (origin.port && !localhostOrigin) ||
    origin.origin !== originHeader ||
    origin.username ||
    origin.password
  ) {
    return { ok: false, status: 400, message: "Invalid website origin." };
  }

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      publicId
    )
  ) {
    return { ok: false, status: 404, message: "Website chat is unavailable." };
  }

  const client = createSupabaseAdminClient();
  const allowed = await enforceWidgetRateLimit(
    client,
    "all",
    "resolve",
    request,
    600,
    60
  );
  if (!allowed) {
    return {
      ok: false,
      status: 429,
      message: "Too many chat requests. Please wait a moment.",
    };
  }

  const { data: widget, error: widgetError } = await client
    .from("connect_widgets")
    .select("id, public_id, workspace_id")
    .eq("public_id", publicId)
    .eq("active", true)
    .maybeSingle();
  if (widgetError) throw widgetError;
  if (!widget) {
    return { ok: false, status: 404, message: "Website chat is unavailable." };
  }

  const { data: domains, error: domainsError } = await client
    .from("connect_widget_domains")
    .select("domain")
    .eq("widget_id", widget.id)
    .eq("active", true);
  if (domainsError) throw domainsError;
  if (!domains.some((domain) => domain.domain === originHost)) {
    return {
      ok: false,
      status: 403,
      message: "This website is not approved to use the chat.",
    };
  }

  return { ok: true, client, widget, origin: origin.origin };
}

export function createWidgetSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashWidgetSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function getBearerToken(request: Request): string | null {
  const authorization = request.headers.get("authorization");
  const match = authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/);
  return match?.[1] ?? null;
}

export async function enforceWidgetRateLimit(
  client: AdminClient,
  publicId: string,
  action: string,
  request: Request,
  limit: number,
  windowSeconds: number
): Promise<boolean> {
  const forwardedIp =
    request.headers.get("x-vercel-forwarded-for") ??
    request.headers.get("x-forwarded-for") ??
    request.headers.get("x-real-ip") ??
    "unknown";
  const ip = forwardedIp.split(",")[0].trim().slice(0, 128) || "unknown";
  const ipHash = createHash("sha256").update(ip).digest("hex");
  const bucketKey = `connect_widget:${action}:${publicId}:${ipHash}`;
  const { data, error } = await client.rpc("connect_enforce_rate_limit", {
    target_bucket_key: bucketKey,
    target_limit: limit,
    target_window_seconds: windowSeconds,
  });
  if (error) throw error;
  return data;
}

export async function readBoundedJson(
  request: Request,
  maxBytes: number
): Promise<
  | { ok: true; value: unknown }
  | { ok: false; reason: "too_large" | "invalid" }
> {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return { ok: false, reason: "too_large" };
  }

  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return { ok: false, reason: "invalid" };
  }

  const reader = request.body?.getReader();
  if (!reader) return { ok: false, reason: "invalid" };

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      await reader.cancel();
      return { ok: false, reason: "too_large" };
    }
    chunks.push(value);
  }

  try {
    const body = Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)));
    return { ok: true, value: JSON.parse(body.toString("utf8")) as unknown };
  } catch {
    return { ok: false, reason: "invalid" };
  }
}
