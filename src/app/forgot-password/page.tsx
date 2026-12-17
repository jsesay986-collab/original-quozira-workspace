import Link from "next/link";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata = {
  title: "Reset password | Quozira Workspace",
};

export default function ForgotPasswordPage() {
  return (
    <main className="auth-page flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12">
      <section className="auth-card w-full max-w-md space-y-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="space-y-2">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
            Quozira Workspace
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
            Reset your password
          </h1>
          <p className="text-sm leading-6 text-zinc-600">
            Enter your account email. If it matches a Workspace account,
            we&apos;ll send a reset link.
          </p>
        </div>
        <ForgotPasswordForm />
        <Link
          className="auth-secondary-link inline-flex min-h-11 items-center text-sm font-medium text-zinc-700 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          href="/login"
        >
          Return to sign in
        </Link>
      </section>
    </main>
  );
}
