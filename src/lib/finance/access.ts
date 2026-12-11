import "server-only";

import { notFound, redirect } from "next/navigation";
import type { ActiveProfile } from "@/lib/auth/guards";
import { requireActiveProfile } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type FinanceAccessLevel = "view" | "full";

export async function requireFinanceAccess(requiredLevel: FinanceAccessLevel) {
  const profile = await requireActiveProfile();

  if (profile.role === "client") {
    notFound();
  }

  const supabase = await createSupabaseServerClient();
  const { data: assurance, error: assuranceError } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (assuranceError) {
    throw assuranceError;
  }

  if (assurance.currentLevel !== "aal2") {
    redirect("/mfa?next=%2Ffinance");
  }

  const { data: allowed, error } = await supabase.rpc(
    "has_finance_access",
    { required_level: requiredLevel }
  );

  if (error) {
    throw error;
  }

  if (!allowed) {
    notFound();
  }

  return { profile, supabase };
}

export async function userHasFinanceAccess(
  profile: ActiveProfile,
  requiredLevel: FinanceAccessLevel = "view"
) {
  if (profile.role === "client") {
    return false;
  }

  const supabase = await createSupabaseServerClient();
  const { data: assurance, error: assuranceError } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (assuranceError) {
    throw assuranceError;
  }

  if (assurance.currentLevel !== "aal2") {
    return false;
  }

  const { data, error } = await supabase.rpc("has_finance_access", {
    required_level: requiredLevel,
  });

  if (error) {
    throw error;
  }

  return data;
}

