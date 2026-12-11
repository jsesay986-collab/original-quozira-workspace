import Link from "next/link";

export const metadata = {
  title: "Password updated | Quozira Workspace",
};

export default function PasswordResetCompletePage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12">
      <section className="w-full max-w-md space-y-5 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="space-y-2">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
            Quozira Workspace
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
            Password updated
          </h1>
          <p className="text-sm leading-6 text-zinc-600">
            Your password has been changed and your active sessions have been
            signed out. Sign in again using your new password.
          </p>
        </div>
        <Link
          className="inline-flex min-h-11 items-center rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          href="/login"
        >
          Return to sign in
        </Link>
      </section>
    </main>
  );
}
