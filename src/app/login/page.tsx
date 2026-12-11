import { Suspense } from "react";
import { LoginForm } from "./login-form";
import { QuoziraLogo } from "@/components/quozira-logo";
import { QuoziraWordmark } from "@/components/quozira-wordmark";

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
        <main className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12">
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
    <main className="relative flex flex-1 items-center justify-center overflow-hidden bg-[var(--brand-navy-deep)] px-4 py-12">
      <div aria-hidden="true" className="absolute -left-24 -top-24 size-72 rounded-full bg-blue-500/15 blur-3xl" />
      <div aria-hidden="true" className="absolute -bottom-32 right-[-5rem] size-96 rounded-full bg-cyan-300/10 blur-3xl" />
      <section className="relative w-full max-w-md rounded-[var(--brand-radius-lg)] border border-white/10 bg-white p-6 shadow-[var(--brand-shadow-menu)] sm:p-8">
        <div className="mb-8 space-y-3">
          <div className="flex items-center gap-3">
            <QuoziraLogo size={44} />
            <QuoziraWordmark className="h-9 w-[128px] object-contain object-left" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
            Sign in to your account
          </h1>
          <p className="text-sm leading-6 text-zinc-600">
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
      </section>
    </main>
  );
}
