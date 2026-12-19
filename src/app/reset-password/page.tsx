import { Suspense } from "react";
import { ResetPasswordForm } from "./reset-password-form";
import { requireAuthenticatedUser } from "@/lib/auth/guards";

export const metadata = {
  title: "Choose a new password | Quozira Workspace",
};

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <main className="auth-page flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12">
          <p className="text-sm text-zinc-600">Checking reset link...</p>
        </main>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}

async function ResetPasswordContent() {
  await requireAuthenticatedUser({ allowUnregisteredMobileSession: true });

  return (
    <main className="auth-page flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12">
      <section className="auth-card w-full max-w-md space-y-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="space-y-2">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
            Quozira Workspace
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
            Choose a new password
          </h1>
          <p className="text-sm leading-6 text-zinc-600">
            Set a new password for your account. You&apos;ll need to sign in
            again after it is changed.
          </p>
        </div>
        <ResetPasswordForm />
      </section>
    </main>
  );
}
