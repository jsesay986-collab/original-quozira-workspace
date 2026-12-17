import { Suspense } from "react";
import { redirect } from "next/navigation";
import { InviteAcceptanceForm } from "./invite-acceptance-form";

export const metadata = {
  title: "Accept invitation | Quozira Workspace",
  referrer: "no-referrer",
};

type InviteTokenType = "invite" | "magiclink";

export default function InviteConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string; type?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="auth-page flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12">
          <p className="text-sm text-zinc-600">Preparing invitation...</p>
        </main>
      }
    >
      <InviteConfirmContent searchParams={searchParams} />
    </Suspense>
  );
}

async function InviteConfirmContent({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string; type?: string }>;
}) {
  const { token_hash: tokenHash, type } = await searchParams;
  const tokenType: InviteTokenType | null =
    type === "invite" || type === "magiclink" ? type : null;

  if (!tokenHash || tokenHash.length > 4096 || !tokenType) {
    redirect("/auth/link-error");
  }

  return (
    <main className="auth-page flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12">
      <section className="auth-card w-full max-w-md space-y-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="space-y-2">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
            Quozira Workspace
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
            Accept your invitation
          </h1>
          <p className="text-sm leading-6 text-zinc-600">
            Choose a password to finish setting up your Workspace account. The
            invitation link is verified only when you submit this form.
          </p>
        </div>
        <InviteAcceptanceForm tokenHash={tokenHash} tokenType={tokenType} />
      </section>
    </main>
  );
}
