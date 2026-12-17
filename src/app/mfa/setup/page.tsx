import { Suspense } from "react";
import { redirect } from "next/navigation";
import { MfaSetupForm } from "./mfa-setup-form";
import { requireMfaProfile } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { QuoziraLogo } from "@/components/quozira-logo";
import { QuoziraWordmark } from "@/components/quozira-wordmark";

export const instant = false;

export default function MfaSetupPage() {
  return (
    <Suspense
      fallback={
        <main className="auth-page flex flex-1 items-center justify-center bg-[var(--brand-surface)] px-4 py-12">
          <p className="text-sm text-slate-600">Checking account security...</p>
        </main>
      }
    >
      <MfaSetupContent />
    </Suspense>
  );
}

async function MfaSetupContent() {
  const profile = await requireMfaProfile();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.mfa.listFactors();

  if (error) {
    throw error;
  }

  if (data.totp.length > 0) {
    redirect("/mfa/verify");
  }

  return (
    <main className="auth-page flex flex-1 items-center justify-center bg-[var(--brand-surface)] px-4 py-12">
      <section className="auth-card w-full max-w-xl space-y-6 rounded-[var(--brand-radius-lg)] border border-[var(--brand-border)] bg-white p-6 shadow-[var(--brand-shadow-card)] sm:p-8">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <QuoziraLogo size={40} />
            <QuoziraWordmark className="h-8 w-[112px] object-contain object-left" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
            {profile.role === "client"
              ? "Set up an authenticator"
              : "Set up two-factor authentication"}
          </h1>
          {profile.role === "client" ? (
            <p className="text-sm leading-6 text-zinc-600">
              An authenticator is optional for client accounts. When enabled,
              you will need its code each time you sign in.
            </p>
          ) : (
            <p className="text-sm leading-6 text-zinc-600">
              Staff accounts must verify a code from an authenticator app before
              accessing protected Workspace features. Finance access always
              requires this second factor.
            </p>
          )}
          <p className="text-sm leading-6 text-zinc-600">
            A desktop authenticator works too: choose its manual setup option
            and enter the secret key shown after you start setup. Keep the key
            private.
          </p>
          {profile.role !== "client" && (
            <p className="rounded-[var(--brand-radius-sm)] border border-amber-300 bg-amber-50 p-3 text-sm leading-6 text-amber-950">
              Supabase recovery codes are not currently available for this
              project. If you lose your authenticator, a verified project owner
              must remove the lost factor through a restricted recovery process.
              Admin access stays blocked until you enroll and verify a new
              authenticator.
            </p>
          )}
          {profile.role === "client" && (
            <p className="rounded-[var(--brand-radius-sm)] border border-amber-300 bg-amber-50 p-3 text-sm leading-6 text-amber-950">
              Authenticator recovery is not self-service yet. If you lose
              access, contact Quozira support; administrator help may be needed
              before you can sign in again.
            </p>
          )}
        </div>
        <MfaSetupForm />
      </section>
    </main>
  );
}
