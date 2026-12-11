import "server-only";

import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type AuthRateLimitAction = "login" | "password_reset";

export function hashSensitiveIdentifier(
  purpose: string,
  value: string
): string {
  const secret = process.env.AUTH_RATE_LIMIT_SECRET;
  if (!secret) {
    throw new Error("AUTH_RATE_LIMIT_SECRET is required for private identifier hashing.");
  }
  return createHmac("sha256", secret)
    .update(`${purpose}\n${value.trim().toLowerCase()}`)
    .digest("hex");
}

export async function consumeAuthRateLimit(
  action: AuthRateLimitAction,
  email: string,
  limit: number,
  windowSeconds: number
): Promise<boolean> {
  const secret = process.env.AUTH_RATE_LIMIT_SECRET;
  if (!secret) {
    throw new Error("AUTH_RATE_LIMIT_SECRET is required for authentication throttling.");
  }

  const requestHeaders = await headers();
  const clientIp =
    requestHeaders.get("x-real-ip") ??
    requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";
  const keyHash = createHmac("sha256", secret)
    .update(`${action}\n${email.trim().toLowerCase()}\n${clientIp}`)
    .digest("hex");
  const { data, error } = await createSupabaseAdminClient().rpc(
    "consume_auth_action_rate_limit",
    {
      target_action: action,
      target_key_hash: keyHash,
      target_limit: limit,
      target_window_seconds: windowSeconds,
    }
  );
  if (error) throw error;
  return data;
}
