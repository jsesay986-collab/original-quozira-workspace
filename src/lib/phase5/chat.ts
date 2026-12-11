import "server-only";

import { createClient } from "@supabase/supabase-js";

export function isChatIntegrationConfigured(): boolean {
  return Boolean(
    process.env.CHAT_SUPABASE_URL &&
      process.env.CHAT_SUPABASE_SERVICE_ROLE_KEY
  );
}

export function createChatSupabaseAdminClient() {
  const url = process.env.CHAT_SUPABASE_URL;
  const serviceRoleKey = process.env.CHAT_SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      "Chat Supabase is not configured. Set CHAT_SUPABASE_URL and CHAT_SUPABASE_SERVICE_ROLE_KEY on the server."
    );
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}
