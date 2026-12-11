import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";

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
    const { error } = await adminClient.from("audit_logs").insert(event);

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
