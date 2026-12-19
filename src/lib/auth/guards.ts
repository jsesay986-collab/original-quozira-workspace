import "server-only";

import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { isCurrentMobileAuthSessionValid } from "@/lib/mobile/auth-session";
import type { AppRole, ProfileStatus } from "@/lib/supabase/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ActiveProfile = {
  id: string;
  role: AppRole;
  status: ProfileStatus;
};

export function isStaffRole(role: AppRole): boolean {
  return (
    role === "super_admin" ||
    role === "admin" ||
    role === "manager" ||
    role === "employee" ||
    role === "accountant"
  );
}

export async function requireAuthenticatedUser(options?: {
  allowUnregisteredMobileSession?: boolean;
}) {
  const supabase = await createSupabaseServerClient();
  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();

  if (claimsError) {
    throw claimsError;
  }

  if (!claimsData?.claims?.sub) {
    redirect("/login");
  }

  const { data, error } = await supabase.auth.getUser();

  if (error) {
    throw error;
  }

  if (!data.user) {
    redirect("/login");
  }

  if (
    !options?.allowUnregisteredMobileSession &&
    !(await isCurrentMobileAuthSessionValid(supabase))
  ) {
    redirect("/login");
  }

  return { supabase, user: data.user };
}

export async function requireInvitedProfile() {
  const { supabase, user } = await requireAuthenticatedUser({
    allowUnregisteredMobileSession: true,
  });
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, email, role, status")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (profile?.status === "active") {
    redirect(getHomePathForRole(profile.role));
  }

  if (
    !profile ||
    profile.status !== "invited" ||
    !user.email ||
    profile.email.toLowerCase() !== user.email.toLowerCase()
  ) {
    notFound();
  }

  return { supabase, user, profile };
}

export const getActiveProfile = cache(
  async (): Promise<ActiveProfile | null> => {
    const supabase = await createSupabaseServerClient();
    const { data: claimsData, error: claimsError } =
      await supabase.auth.getClaims();

    if (claimsError) {
      throw claimsError;
    }

    const claims = claimsData?.claims;

    if (!claims?.sub) {
      return null;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, role, status")
      .eq("id", claims.sub)
      .maybeSingle();

    if (profileError) {
      throw profileError;
    }

    if (!profile || profile.status !== "active") {
      return null;
    }

    if (!(await isCurrentMobileAuthSessionValid(supabase))) {
      return null;
    }

    return profile;
  }
);

export async function requireActiveProfile(): Promise<ActiveProfile> {
  const profile = await getActiveProfile();

  if (!profile) {
    redirect("/login");
  }

  return profile;
}

export async function requireRole(
  allowedRoles: readonly AppRole[]
): Promise<ActiveProfile> {
  const profile = await requireActiveProfile();

  if (!allowedRoles.includes(profile.role)) {
    notFound();
  }

  if (isStaffRole(profile.role)) {
    const supabase = await createSupabaseServerClient();
    const { data, error } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

    if (error) {
      throw error;
    }

    if (data.currentLevel !== "aal2") {
      redirect("/mfa");
    }
  }

  return profile;
}

export async function requireAdminMfaProfile(): Promise<ActiveProfile> {
  const profile = await requireActiveProfile();

  if (!profile) {
    redirect("/login");
  }

  if (profile.role !== "super_admin" && profile.role !== "admin") {
    notFound();
  }

  return profile;
}

export async function requireMfaProfile(): Promise<ActiveProfile> {
  return requireActiveProfile();
}

export async function requireStaffProfile(): Promise<ActiveProfile> {
  return requireRole([
    "super_admin",
    "admin",
    "manager",
    "employee",
    "accountant",
  ]);
}

export async function requireAdminProfile(): Promise<ActiveProfile> {
  return requireRole(["super_admin", "admin"]);
}

export async function requireClientProfile(): Promise<ActiveProfile> {
  return requireRole(["client"]);
}

export function getHomePathForRole(
  role: AppRole
): "/admin" | "/portal" | "/finance" {
  if (role === "client") {
    return "/portal";
  }

  if (role === "accountant") {
    return "/finance";
  }

  return "/admin";
}
