import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Database, Json } from "@/lib/supabase/database.types";

const sensitiveAuditKeys = new Set([
  "email",
  "recipient_email",
  "sender_email",
  "billing_email",
  "phone",
  "subject",
  "body",
  "description",
  "note",
  "review_note",
  "reason",
  "payee",
  "paid_by",
  "full_name",
  "legal_name",
  "billing_address",
  "smtp_host",
]);

function redactAuditValue(value: Json): Json {
  if (Array.isArray(value)) {
    return value.map((item) => redactAuditValue(item));
  }
  if (value && typeof value === "object") {
    const redacted: { [key: string]: Json | undefined } = {};
    for (const [key, item] of Object.entries(value)) {
      if (!sensitiveAuditKeys.has(key.toLowerCase()) && item !== undefined) {
        redacted[key] = redactAuditValue(item);
      }
    }
    return redacted;
  }
  return value;
}

export type AuthenticationAuditAction =
  | "auth.login"
  | "auth.login_failed"
  | "auth.mfa_enrolled"
  | "auth.mfa_verified"
  | "auth.password_reset"
  | "auth.invite_accepted";

export async function recordAuditEvent(
  sessionClient: SupabaseClient<Database>,
  event: Database["public"]["Tables"]["audit_logs"]["Insert"],
  auditClient?: SupabaseClient<Database>
) {
  try {
    const adminClient = auditClient ?? createSupabaseAdminClient();
    const { error } = await adminClient.from("audit_logs").insert({
      ...event,
      old_data:
        event.old_data === null || event.old_data === undefined
          ? event.old_data
          : redactAuditValue(event.old_data),
      new_data:
        event.new_data === null || event.new_data === undefined
          ? event.new_data
          : redactAuditValue(event.new_data),
    });

    if (error) {
      throw error;
    }
  } catch (error) {
    const { error: signOutError } = await sessionClient.auth.signOut();

    if (signOutError) {
      throw signOutError;
    }

    throw error;
  }
}

export async function recordAuthenticationEvent(
  sessionClient: SupabaseClient<Database>,
  actorId: string,
  action: AuthenticationAuditAction
) {
  await recordAuditEvent(sessionClient, {
    actor_id: actorId,
    action,
    entity_type: "profile",
    entity_id: actorId,
  });
}
