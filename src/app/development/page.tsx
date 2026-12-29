import Link from "next/link";
import { QuoziraWordmark } from "@/components/quozira-wordmark";

export const metadata = {
  title: "Web & App Development | Quozira",
  description:
    "A clear, collaborative process for planning, designing, building, testing, and launching your digital project with Quozira.",
};

const stages = [
  {
    title: "Planning",
    description: "Agree on goals, scope, deliverables, and what is out of scope.",
  },
  {
    title: "Design",
    description: "Review the proposed experience and key interface decisions.",
  },
  {
    title: "Development",
    description: "Track progress and review a protected working preview.",
  },
  {
    title: "Testing",
    description: "Review the build, share feedback, and track requested changes.",
  },
  {
    title: "Launch",
    description: "Approve the final stage and coordinate the release.",
  },
];

export default function DevelopmentServicePage() {
  return (
    <main className="flex-1 bg-[var(--brand-surface)] text-[var(--foreground)]">
      <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-24">
        <Link aria-label="Quozira Workspace" className="mb-12 inline-flex" href="/login">
          <QuoziraWordmark className="h-10 w-auto" />
        </Link>
        <header className="max-w-3xl space-y-6">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--brand-blue)]">
            Quozira Development
          </p>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight text-[var(--brand-navy)] sm:text-5xl">
            Your project, with a clear path from idea to launch.
          </h1>
          <p className="text-lg leading-8 text-slate-600">
            Work with our team through defined stages, review progress in your
            private Project Space, and keep scope, feedback, files, and
            approvals together.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <a
              className="inline-flex min-h-12 items-center justify-center rounded-lg bg-[var(--brand-navy)] px-5 py-3 font-semibold text-white hover:bg-[var(--brand-navy-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
              href="mailto:business@quozira.com?subject=Business%20consultation%20-%20development"
            >
              Request a Business Consultation
            </a>
            <Link
              className="inline-flex min-h-12 items-center justify-center rounded-lg border border-[var(--brand-navy)] px-5 py-3 font-semibold text-[var(--brand-navy)] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
              href="/project-access"
            >
              Project Access
            </Link>
          </div>
        </header>

        <section className="mt-16 space-y-6" aria-labelledby="process-title">
          <div className="max-w-2xl space-y-2">
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[var(--brand-blue)]">
              The process
            </p>
            <h2
              className="text-2xl font-semibold tracking-tight text-[var(--brand-navy)]"
              id="process-title"
            >
              Shared milestones. One private project space.
            </h2>
          </div>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {stages.map((stage, index) => (
              <li
                className="rounded-xl border border-[var(--brand-border)] bg-white p-5 shadow-sm"
                key={stage.title}
              >
                <p className="text-sm font-semibold text-[var(--brand-cyan)]">
                  {String(index + 1).padStart(2, "0")}
                </p>
                <h3 className="mt-3 font-semibold text-[var(--brand-navy)]">
                  {stage.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {stage.description}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-12 rounded-2xl bg-[var(--brand-navy)] p-6 text-white sm:p-8">
          <h2 className="text-xl font-semibold">Stay informed as we build.</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-blue-100">
            Your private space brings together the agreed scope, stage progress,
            protected previews, shared files, comments, change requests, and
            stage approvals. Your access code is project-specific and can be
            renewed or revoked by the project team.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <a
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-white px-4 py-2 font-semibold text-[var(--brand-navy)] hover:bg-blue-50"
              href="mailto:business@quozira.com?subject=Business%20consultation%20-%20development"
            >
              Request a Business Consultation
            </a>
            <Link
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-white/60 px-4 py-2 font-semibold text-white hover:bg-white/10"
              href="/project-access"
            >
              Project Access
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
