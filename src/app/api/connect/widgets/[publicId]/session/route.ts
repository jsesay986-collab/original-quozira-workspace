import { randomUUID } from "node:crypto";
import { z } from "zod";
import { isConnectEnabled } from "@/lib/connect/availability";
import {
  createWidgetCorsHeaders,
  createWidgetSessionToken,
  enforceWidgetRateLimit,
  getBearerToken,
  hashWidgetSessionToken,
  readBoundedJson,
  resolvePublicWidgetAccess,
  widgetJsonResponse,
} from "@/lib/connect/public-widget";

const sessionBodySchema = z.object({}).strict();

export async function OPTIONS(
  request: Request,
  context: { params: Promise<{ publicId: string }> }
) {
  if (!isConnectEnabled()) {
    return widgetJsonResponse({ message: "Website chat is unavailable." }, 503);
  }
  const { publicId } = await context.params;
  const access = await resolvePublicWidgetAccess(publicId, request);
  if (!access.ok) {
    return widgetJsonResponse({ message: access.message }, access.status);
  }
  return new Response(null, {
    status: 204,
    headers: createWidgetCorsHeaders(access.origin),
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ publicId: string }> }
) {
  if (!isConnectEnabled()) {
    return widgetJsonResponse({ message: "Website chat is unavailable." }, 503);
  }
  const { publicId } = await context.params;
  const access = await resolvePublicWidgetAccess(publicId, request);
  if (!access.ok) {
    return widgetJsonResponse({ message: access.message }, access.status);
  }

  const allowed = await enforceWidgetRateLimit(
    access.client,
    publicId,
    "session",
    request,
    20,
    60
  );
  if (!allowed) {
    return widgetJsonResponse(
      { message: "Too many chat requests. Please wait a moment." },
      429,
      access.origin
    );
  }

  const body = await readBoundedJson(request, 1024);
  if (!body.ok) {
    return widgetJsonResponse(
      { message: body.reason === "too_large" ? "Request is too large." : "Invalid request." },
      body.reason === "too_large" ? 413 : 400,
      access.origin
    );
  }
  if (!sessionBodySchema.safeParse(body.value).success) {
    return widgetJsonResponse({ message: "Invalid request." }, 400, access.origin);
  }

  const bearerToken = getBearerToken(request);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  if (request.headers.has("authorization") && !bearerToken) {
    return widgetJsonResponse({ message: "Chat session expired." }, 401, access.origin);
  }

  if (bearerToken) {
    const { data: session, error: sessionError } = await access.client
      .from("connect_widget_sessions")
      .select("id, visitor_id, expires_at")
      .eq("widget_id", access.widget.id)
      .eq("token_hash", hashWidgetSessionToken(bearerToken))
      .gt("expires_at", now.toISOString())
      .maybeSingle();
    if (sessionError) throw sessionError;
    if (!session) {
      return widgetJsonResponse(
        { message: "Chat session expired." },
        401,
        access.origin
      );
    }

    const { error: refreshError } = await access.client
      .from("connect_widget_sessions")
      .update({ last_seen_at: now.toISOString(), expires_at: expiresAt })
      .eq("id", session.id);
    if (refreshError) throw refreshError;

    return widgetJsonResponse(
      { token: bearerToken, expiresAt },
      200,
      access.origin
    );
  }

  const token = createWidgetSessionToken();
  const visitorKey = randomUUID();
  const { data: visitor, error: visitorError } = await access.client
    .from("connect_visitors")
    .insert({
      workspace_id: access.widget.workspace_id,
      visitor_key: visitorKey,
      initial_url: access.origin,
    })
    .select("id")
    .single();
  if (visitorError) throw visitorError;

  const { error: sessionInsertError } = await access.client
    .from("connect_widget_sessions")
    .insert({
      workspace_id: access.widget.workspace_id,
      widget_id: access.widget.id,
      visitor_id: visitor.id,
      token_hash: hashWidgetSessionToken(token),
      expires_at: expiresAt,
    });
  if (sessionInsertError) {
    const { error: cleanupError } = await access.client
      .from("connect_visitors")
      .delete()
      .eq("id", visitor.id);
    if (cleanupError) {
      throw new Error(
        `Could not create the chat session (${sessionInsertError.message}) or remove its incomplete visitor record (${cleanupError.message}).`
      );
    }
    throw sessionInsertError;
  }

  return widgetJsonResponse({ token, expiresAt }, 201, access.origin);
}
