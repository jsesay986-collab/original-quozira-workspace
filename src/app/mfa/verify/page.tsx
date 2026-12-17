import { Suspense } from "react";
import { redirect } from "next/navigation";
import { MfaVerifyForm } from "./mfa-verify-form";
import {
  getHomePathForRole,
  isStaffRole,
  requireMfaProfile,
} from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { QuoziraLogo } from "@/components/quozira-logo";
import { QuoziraWordmark } from "@/components/quozira-wordmark";

export const instant = false;

export default function MfaVerifyPage() {
  return (
    <Suspense
      fallback={
        <main className="auth-page flex flex-1 items-center justify-center bg-[var(--brand-surface)] px-4 py-12">
          <p className="text-sm text-slate-600">Checking account security...</p>
        </main>
      }
    >
      <MfaVerifyContent />
    </Suspense>
  );
}

async function MfaVerifyContent() {
  const profile = await requireMfaProfile();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.mfa.listFactors();

  if (error) {
    throw error;
  }

  if (data.totp.length === 0) {
    redirect(
      isStaffRole(profile.role)
        ? "/mfa/setup"
        : getHomePathForRole(profile.role)
    );
  }

  const factors = data.totp.map((factor) => ({
    id: factor.id,
    name: factor.friendly_name ?? "Authenticator app",
  }));

  return (
    <main className="auth-page flex flex-1 items-center justify-center bg-[var(--brand-surface)] px-4 py-12">
      <section className="auth-card w-full max-w-md space-y-6 rounded-[var(--brand-radius-lg)] border border-[var(--brand-border)] bg-white p-6 shadow-[var(--brand-shadow-card)] sm:p-8">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <QuoziraLogo size={40} />
            <QuoziraWordmark className="h-8 w-[112px] object-contain object-left" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
            Verify it&apos;s you
          </h1>
          <p className="text-sm leading-6 text-zinc-600">
            {profile.role === "client"
              ? "Your account uses an authenticator. Enter its current 6-digit code to continue."
              : "Enter the current 6-digit code from your authenticator app."}
          </p>
        </div>
        <MfaVerifyForm factors={factors} />
      </section>
    </main>
  );
}
