import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { QuoziraWordmark } from "@/components/quozira-wordmark";
import { isClientProjectSpaceEnabled } from "@/lib/project-space/availability";

export const instant = false;

export const metadata = {
  title: "Project Access | Quozira",
  robots: { index: false, follow: false },
};

export default async function ProjectAccessPage({
  searchParams,
}: {
  searchParams: Promise<{ invalid?: string }>;
}) {
  await io();
  if (!isClientProjectSpaceEnabled()) notFound();
  const query = await searchParams;

  return (
    <main className="flex flex-1 items-center justify-center bg-[var(--brand-surface)] px-4 py-12">
      <section className="w-full max-w-lg space-y-6 rounded-2xl border border-[var(--brand-border)] bg-white p-6 shadow-sm sm:p-8">
        <Link aria-label="Quozira Development" className="inline-flex" href="/development">
          <QuoziraWordmark className="h-9 w-auto" />
        </Link>
        <header className="space-y-2">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[var(--brand-blue)]">
            Client Project Space
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--brand-navy)]">
            Project Access
          </h1>
          <p className="text-sm leading-6 text-slate-600">
            Enter the access code provided by your Quozira project team.
          </p>
        </header>
        {query.invalid === "1" && (
          <p
            className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
            role="alert"
          >
            The code could not be accepted. Check it or ask your project team
            for help.
          </p>
        )}
        <form action="/api/project-space/access" method="post" className="space-y-4">
          <label className="block space-y-2 text-sm font-medium text-slate-800">
            <span>Access code</span>
            <input
              autoComplete="off"
              className="min-h-12 w-full rounded-lg border border-slate-300 px-3 text-base tracking-wide focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
              maxLength={64}
              name="code"
              required
              spellCheck={false}
              type="text"
            />
          </label>
          <button
            className="min-h-12 w-full rounded-lg bg-[var(--brand-navy)] px-5 py-3 font-semibold text-white hover:bg-[var(--brand-navy-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
            type="submit"
          >
            Open project
          </button>
        </form>
        <p className="text-xs leading-5 text-slate-500">
          Keep your code private. Anyone who has a valid code may access its
          project until the code expires or is revoked.
        </p>
      </section>
    </main>
  );
}
