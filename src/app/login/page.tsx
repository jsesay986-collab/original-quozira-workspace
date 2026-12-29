import { Suspense } from "react";
import { LoginForm } from "./login-form";
import { QuoziraWordmark } from "@/components/quozira-wordmark";
import Link from "next/link";

export const metadata = {
  title: "Sign in | Quozira Workspace",
};

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; invitation?: string }>;
}) {
  return (
    <Suspense
      fallback={
      <main className="auth-page flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12">
          <p className="text-sm text-zinc-600">Preparing sign-in...</p>
        </main>
      }
    >
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; invitation?: string }>;
}) {
  const { error, invitation } = await searchParams;

  return (
    <main className="auth-page relative flex flex-1 items-center justify-center overflow-hidden bg-[var(--brand-navy-deep)] px-4 py-12">
      <div aria-hidden="true" className="pointer-events-none absolute -left-24 -top-24 size-72 rounded-full bg-blue-500/15 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 right-[-5rem] size-96 rounded-full bg-cyan-300/10 blur-3xl" />
      <section className="auth-card auth-card-login relative w-full max-w-md rounded-[var(--brand-radius-lg)] border border-white/10 bg-white p-6 shadow-[var(--brand-shadow-menu)] sm:p-8">
        <div className="auth-card-heading mb-8 space-y-3">
          <QuoziraWordmark className="h-10 w-auto max-w-full object-contain object-left" />
          <h1 className="text-[1.65rem] font-semibold leading-tight tracking-tight text-slate-950">
            Sign in to your account
          </h1>
          <p className="text-sm leading-5 text-zinc-600">
            Access is available to invited and activated users only.
          </p>
        </div>
        {error === "auth-unavailable" && (
          <p className="mb-5 text-sm text-red-700" role="alert">
            Sign-in is temporarily unavailable. Please try again shortly.
          </p>
        )}
        {invitation === "accepted" && (
          <p className="mb-5 text-sm text-emerald-800" role="status">
            Invitation accepted. Sign in with your email and new password.
          </p>
        )}
        <LoginForm />
        <div className="auth-download mt-5 border-t border-slate-200 pt-4 text-center">
          <a
            className="inline-flex min-h-11 w-full items-center justify-center rounded-[var(--brand-radius-sm)] border border-[var(--brand-blue)] px-4 py-2.5 text-sm font-medium text-[var(--brand-blue)] transition hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
            href="/downloads/quozira-workspace.apk"
            download
          >
            Download the Android app (APK)
          </a>
          <p className="auth-download-hint mt-2 text-xs leading-5 text-zinc-600">
            Android only. Install after downloading.
          </p>
        </div>
        <p className="mt-5 text-center text-sm text-slate-600">
          <Link className="font-semibold text-[var(--brand-blue)] underline" href="/development">
            Explore Quozira Development services
          </Link>
        </p>
      </section>
    </main>
  );
}
