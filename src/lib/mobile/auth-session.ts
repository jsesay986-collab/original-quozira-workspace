import "server-only";

import { headers } from "next/headers";
import { MOBILE_APP_USER_AGENT_MARKER } from "@/lib/mobile/constants";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type ServerSupabaseClient = Awaited<
  ReturnType<typeof createSupabaseServerClient>
>;

async function isMobileAppRequest() {
  const userAgent = (await headers()).get("user-agent") ?? "";
  return userAgent.includes(MOBILE_APP_USER_AGENT_MARKER);
}

export async function registerMobileAuthSession(
  supabase: ServerSupabaseClient
) {
  if (!(await isMobileAppRequest())) return;

  const { error } = await supabase.rpc("register_mobile_auth_session");
  if (error) throw error;
}

export async function isCurrentMobileAuthSessionValid(
  supabase: ServerSupabaseClient
) {
  if (!(await isMobileAppRequest())) return true;

  const { data, error } = await supabase.rpc(
    "is_mobile_auth_session_valid"
  );
  if (error) throw error;
  return data;
}

export async function consumeMobilePinLoginBypass() {
  if (!(await isMobileAppRequest())) return false;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc(
    "consume_mobile_pin_login_bypass"
  );
  if (error) throw error;
  return data;
}
