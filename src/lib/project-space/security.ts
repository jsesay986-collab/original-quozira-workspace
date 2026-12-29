import "server-only";

import { createHmac, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const projectSpaceCookieName = "qz_project_space";
export const projectSpaceSessionSeconds = 60 * 60 * 24;
const codePattern = /^qz_[A-Za-z0-9_-]{43}$/;
const sessionPattern = /^[A-Za-z0-9_-]{43}$/;

function getSecret() {
  const secret = process.env.CLIENT_PROJECT_SPACE_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error(
      "CLIENT_PROJECT_SPACE_SECRET must contain at least 32 bytes before project space access can be used."
    );
  }
  return secret;
}

function digest(purpose: string, value: string) {
  return createHmac("sha256", getSecret())
    .update(`${purpose}\n${value}`)
    .digest("hex");
}

export function createProjectSpaceCode() {
  const code = `qz_${randomBytes(32).toString("base64url")}`;
  return { code, codeHash: digest("access-code-v1", code) };
}

export function hashProjectSpaceCode(code: string) {
  return digest("access-code-v1", code.trim());
}

export function createProjectSpaceSessionToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: digest("session-token-v1", token) };
}

export function hashProjectSpaceSessionToken(token: string) {
  return digest("session-token-v1", token);
}

export function isValidProjectSpaceCode(code: string) {
  return codePattern.test(code);
}

export function isValidProjectSpaceSessionToken(token: string) {
  return sessionPattern.test(token);
}

export async function getProjectSpaceSession() {
  const token = (await cookies()).get(projectSpaceCookieName)?.value;
  if (!token || !isValidProjectSpaceSessionToken(token)) return null;

  const sessionHash = hashProjectSpaceSessionToken(token);
  const { data, error } = await createSupabaseAdminClient().rpc(
    "project_space_session_project",
    { target_session_hash: sessionHash }
  );
  if (error) throw error;
  const session = data[0];
  if (!session) return null;
  return {
    projectId: session.project_id,
    sessionId: session.session_id,
    sessionHash,
  };
}

export async function getProjectSpaceRateLimitHash() {
  const requestHeaders = await headers();
  const clientIp =
    requestHeaders.get("x-real-ip") ??
    requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";
  return digest("access-attempt-v1", clientIp);
}

export function projectSpaceCookieOptions(expiresAt: string) {
  const expires = new Date(expiresAt);
  const maxAge = Math.max(
    0,
    Math.floor((expires.getTime() - Date.now()) / 1000)
  );
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
    expires,
    maxAge,
  };
}

export function sameOriginPost(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  return origin === new URL(request.url).origin;
}

export function getConfiguredPreviewOrigin() {
  const configuredOrigin = process.env.CLIENT_PROJECT_PREVIEW_ORIGIN;
  const previewToken = process.env.CLIENT_PROJECT_PREVIEW_TOKEN;
  if (!configuredOrigin || !previewToken) return null;
  if (Buffer.byteLength(previewToken, "utf8") < 32) {
    throw new Error(
      "CLIENT_PROJECT_PREVIEW_TOKEN must contain at least 32 bytes."
    );
  }

  let origin: URL;
  try {
    origin = new URL(configuredOrigin);
  } catch {
    throw new Error("CLIENT_PROJECT_PREVIEW_ORIGIN must be an absolute HTTPS origin.");
  }

  if (
    origin.protocol !== "https:" ||
    origin.username ||
    origin.password ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash
  ) {
    throw new Error(
      "CLIENT_PROJECT_PREVIEW_ORIGIN must be an HTTPS origin without credentials, path, query, or fragment."
    );
  }
  return { origin, previewToken };
}
