import { Suspense } from "react";
import Link from "next/link";
import { exchangeRecoveryCode } from "../actions";

export const metadata = {
  title: "Confirm password reset | Quozira Workspace",
};

export default async function ConfirmRecoveryPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string | string[] }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="auth-page flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12">
          <p className="text-sm text-zinc-600">Loading password reset...</p>
        </main>
      }
    >
      <RecoveryConfirmation searchParams={searchParams} />
    </Suspense>
  );
}

async function RecoveryConfirmation({
  searchParams,
}: {
  searchParams: Promise<{ code?: string | string[] }>;
}) {
  const { code } = await searchParams;
  const recoveryCode = typeof code === "string" ? code : null;

  return (
    <main className="auth-page flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12">
      <section className="auth-card w-full max-w-md space-y-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="space-y-2">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
            Quozira Workspace
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
            Confirm password reset
          </h1>
          <p className="text-sm leading-6 text-zinc-600">
            Continue to verify this reset link and choose a new password.
          </p>
        </div>
        {recoveryCode ? (
          <form action={exchangeRecoveryCode}>
            <input name="code" type="hidden" value={recoveryCode} />
            <button
              className="min-h-11 w-full rounded-lg bg-zinc-900 px-4 py-2.5 font-medium text-white transition hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
              type="submit"
            >
              Continue to password reset
            </button>
          </form>
        ) : (
          <p className="text-sm text-red-700">
            This reset link is incomplete. Request a new one and try again.
          </p>
        )}
        <Link
          className="inline-flex min-h-11 items-center text-sm font-medium text-zinc-700 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          href="/login"
        >
          Return to sign in
        </Link>
      </section>
    </main>
  );
}
