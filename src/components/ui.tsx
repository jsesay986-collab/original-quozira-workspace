import type { ReactNode } from "react";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--brand-muted)]">
            {eyebrow}
          </p>
        )}
        <h1 className="mt-1 break-words text-2xl font-semibold tracking-tight text-[var(--foreground)] sm:text-3xl">
          {title}
        </h1>
        {description && (
          <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--brand-muted)]">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="shrink-0">{actions}</div>}
    </header>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-[var(--brand-radius-lg)] border border-[var(--brand-border)] bg-[var(--brand-card)] p-5 shadow-[var(--brand-shadow-card)] sm:p-6 ${className}`}
    >
      {children}
    </section>
  );
}

const statusStyles: Record<string, string> = {
  active: "bg-[#ddf7f4] text-[#0b635f] border-[#a5e8e2]",
  approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
  archived: "bg-slate-100 text-slate-700 border-slate-300",
  completed: "bg-emerald-50 text-emerald-800 border-emerald-200",
  failed: "bg-red-50 text-red-800 border-red-200",
  inactive: "bg-slate-100 text-slate-700 border-slate-300",
  in_progress: "bg-sky-50 text-sky-800 border-sky-200",
  information: "bg-sky-50 text-sky-800 border-sky-200",
  overdue: "bg-red-50 text-red-800 border-red-200",
  paid: "bg-emerald-50 text-emerald-800 border-emerald-200",
  pending: "bg-amber-50 text-amber-900 border-amber-200",
  rejected: "bg-red-50 text-red-800 border-red-200",
  resolved: "bg-emerald-50 text-emerald-800 border-emerald-200",
  success: "bg-emerald-50 text-emerald-800 border-emerald-200",
  urgent: "bg-red-50 text-red-800 border-red-200",
  warning: "bg-amber-50 text-amber-900 border-amber-200",
  void: "bg-amber-50 text-amber-900 border-amber-200",
  deleted: "bg-red-50 text-red-800 border-red-200",
  invited: "bg-sky-50 text-sky-800 border-sky-200",
  suspended: "bg-slate-100 text-slate-700 border-slate-300",
  paused: "bg-amber-50 text-amber-900 border-amber-200",
  ended: "bg-slate-100 text-slate-700 border-slate-300",
  lead: "bg-sky-50 text-sky-800 border-sky-200",
};

export function StatusBadge({ status }: { status: string }) {
  const normalized = status.trim().toLowerCase();
  return (
    <span
      className={`inline-flex min-h-7 items-center rounded-full border px-2.5 text-xs font-semibold ${
        statusStyles[normalized] ??
        "bg-slate-100 text-slate-700 border-slate-300"
      }`}
    >
      {status
        .replaceAll("_", " ")
        .replace(/(^|\s)\S/g, (character) => character.toUpperCase())}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-[var(--brand-radius-lg)] border border-dashed border-[var(--brand-border)] bg-white px-5 py-10 text-center shadow-sm">
      <p className="text-base font-semibold text-[var(--foreground)]">{title}</p>
      <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-[var(--brand-muted)]">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function DataTable({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}) {
  return (
    <div className="overflow-x-auto rounded-[var(--brand-radius-lg)] border border-[var(--brand-border)] bg-white shadow-[var(--brand-shadow-card)]">
      <table
        aria-label={label}
        className="w-full min-w-[42rem] border-collapse text-left text-sm"
      >
        {children}
      </table>
    </div>
  );
}
