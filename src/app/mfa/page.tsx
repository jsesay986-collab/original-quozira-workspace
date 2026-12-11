import { Suspense } from "react";
import { redirect } from "next/navigation";
import {
  getHomePathForRole,
  isStaffRole,
  requireMfaProfile,
} from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const instant = false;

export default function MfaRouterPage({
  searchParams,
}: PageProps<"/mfa">) {
  return (
    <Suspense fallback={null}>
      <MfaRouterContent searchParams={searchParams} />
    </Suspense>
  );
}

async function MfaRouterContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}): Promise<never> {
  const profile = await requireMfaProfile();
  const params = await searchParams;
  const financeNext = params.next === "/finance";

  if (financeNext && profile.role === "client") {
    redirect(getHomePathForRole(profile.role));
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.mfa.listFactors();

  if (error) {
    throw error;
  }

  if (data.totp.length > 0) {
    redirect(financeNext ? "/mfa/verify?next=%2Ffinance" : "/mfa/verify");
  }

  redirect(
    isStaffRole(profile.role) || financeNext
      ? "/mfa/setup"
      : getHomePathForRole(profile.role)
  );
}
