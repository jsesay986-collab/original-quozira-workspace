import Link from "next/link";

export const metadata = {
  title: "Link unavailable | Quozira Workspace",
};

export default function AuthLinkErrorPage() {
  return (
    <main className="auth-page flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12">
      <section className="auth-card w-full max-w-md space-y-5 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="space-y-2">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
            Quozira Workspace
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
            This link is unavailable
          </h1>
          <p className="text-sm leading-6 text-zinc-600">
            This link may have expired or already been used. If it was an
            invitation, ask your Workspace administrator to resend it. If it
            was for a password reset, request a new link.
          </p>
        </div>
        <div className="flex flex-col gap-2 text-sm font-medium">
          <Link
            className="inline-flex min-h-11 items-center rounded-lg border border-zinc-300 px-4 text-zinc-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            href="/forgot-password"
          >
            Request a password reset
          </Link>
          <Link
            className="inline-flex min-h-11 items-center rounded-lg px-4 text-zinc-700 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            href="/login"
          >
            Return to sign in
          </Link>
        </div>
      </section>
    </main>
  );
}
