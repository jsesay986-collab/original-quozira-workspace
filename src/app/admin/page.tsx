import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { requireStaffProfile } from "@/lib/auth/guards";
import { getAdminDashboardSummary } from "@/lib/admin/dashboard";
import { Card, PageHeader } from "@/components/ui";
import { LocalDateTime } from "@/components/local-date-time";
import { StaffWorkOverview } from "./staff-work-overview";
import {
  isPhase4Enabled,
} from "@/lib/phase4/availability";
import { isPhase5Enabled } from "@/lib/phase5/availability";
import { isPhase7Enabled } from "@/lib/phase7/availability";

export const instant = false;

export const metadata = {
  title: "Overview | Quozira Workspace",
};

export default function AdminDashboardPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-zinc-600">Loading workspace overview...</p>
      }
    >
      <AdminDashboardContent />
    </Suspense>
  );
}

async function AdminDashboardContent() {
  await io();
  const profile = await requireStaffProfile();

  if (profile.role !== "super_admin" && profile.role !== "admin") {
    return <StaffWorkOverview profileId={profile.id} role={profile.role} />;
  }

  const summary = await getAdminDashboardSummary();
  const showProjects = isPhase4Enabled();
  const showTickets = isPhase5Enabled();
  const showInvoices = isPhase7Enabled();

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Admin workspace"
        title="Overview"
        description="These figures come from enabled Workspace modules and database records."
      />

      <section
        aria-label="Workspace account and activity statistics"
        className="grid gap-px overflow-hidden rounded-lg border border-[var(--brand-border)] bg-[var(--brand-border)] sm:grid-cols-2 xl:grid-cols-3"
      >
        <MetricCard
          label="Active Workspace users"
          value={summary.activeProfiles.toLocaleString()}
        />
        <MetricCard
          label="Invited Workspace users"
          value={summary.invitedProfiles.toLocaleString()}
        />
        <MetricCard
          label="Audit events in the last 7 days"
          value={summary.recentAuditEvents.toLocaleString()}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Business modules</h2>
        <div className="grid gap-px overflow-hidden rounded-lg border border-[var(--brand-border)] bg-[var(--brand-border)] sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Client companies"
            value={summary.clientCompanies.toLocaleString()}
          />
          {showProjects && summary.activeProjects !== null && (
            <MetricCard
              label="Active projects"
              value={summary.activeProjects.toLocaleString()}
            />
          )}
          {showTickets && summary.openTickets !== null && (
            <MetricCard
              label="Open tickets"
              value={summary.openTickets.toLocaleString()}
            />
          )}
          {showInvoices && summary.unpaidInvoices !== null && (
            <MetricCard
              label="Unpaid invoices"
              value={summary.unpaidInvoices.toLocaleString()}
            />
          )}
        </div>
      </section>

      <section aria-label="Recent administrative activity" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Recent activity</h2>
          <Link
            className="text-sm font-medium text-[var(--brand-blue-hover)] underline underline-offset-4"
            href="/admin/audit-logs"
          >
            View audit log
          </Link>
        </div>
        <Card>
          {summary.recentAuditActivity.length === 0 ? (
            <p className="text-sm text-slate-600">
              No administrative activity has been recorded in the last 7 days.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--brand-border)]">
              {summary.recentAuditActivity.map((event) => (
                <li
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  key={event.id}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{event.action}</p>
                    <p className="mt-1 text-xs text-slate-600">
                      {event.entity_type}
                    </p>
                  </div>
                  <LocalDateTime value={event.created_at} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>
      <StaffWorkOverview profileId={profile.id} role={profile.role} />
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <article className="min-h-32 bg-[var(--brand-card)] px-5 py-4">
      <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--brand-muted)]">{label}</h2>
      <p className="mt-5 text-3xl font-semibold tracking-tight text-[var(--foreground)]">{value}</p>
    </article>
  );
}
