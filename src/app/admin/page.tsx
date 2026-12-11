import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { requireStaffProfile } from "@/lib/auth/guards";
import { getAdminDashboardSummary } from "@/lib/admin/dashboard";
import { Card, PageHeader } from "@/components/ui";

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
    return (
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-semibold tracking-tight">
          Staff workspace
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
          Your staff access is confirmed. Administrative metrics and workspace
          settings are available only to administrators.
        </p>
      </section>
    );
  }

  const summary = await getAdminDashboardSummary();

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Admin workspace"
        title="Overview"
        description="These figures come from the Workspace database. Modules without database tables are marked unavailable until their phase is built."
      />

      <section
        aria-label="Workspace account and activity statistics"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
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
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Client companies"
            value={summary.clientCompanies.toLocaleString()}
          />
          {summary.activeProjects === null ? (
            <UnavailableMetric
              label="Active projects"
              phase="Phase 4 (disabled until enabled)"
            />
          ) : (
            <MetricCard
              label="Active projects"
              value={summary.activeProjects.toLocaleString()}
            />
          )}
          {summary.openTickets === null ? (
            <UnavailableMetric label="Open tickets" phase="Phase 5 (disabled until enabled)" />
          ) : (
            <MetricCard
              label="Open tickets"
              value={summary.openTickets.toLocaleString()}
            />
          )}
          {summary.unpaidInvoices === null ? (
            <UnavailableMetric
              label="Phase 7: Finance documents"
              phase="Migration pending; invoice totals unavailable"
              status="Implementation ready"
              links={[
                { href: "/finance/quotations", label: "Quotations" },
                { href: "/finance/invoices", label: "Invoices" },
              ]}
            />
          ) : (
            <MetricCard
              label="Unpaid invoices"
              value={summary.unpaidInvoices.toLocaleString()}
            />
          )}
        </div>
      </section>
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-5">
      <h2 className="text-sm font-medium text-slate-600">{label}</h2>
      <p className="mt-3 text-3xl font-semibold tracking-tight">{value}</p>
    </Card>
  );
}

function UnavailableMetric({
  label,
  phase,
  status = "Not available yet",
  links,
}: {
  label: string;
  phase: string;
  status?: string;
  links?: { href: string; label: string }[];
}) {
  return (
    <Card className="border-dashed bg-slate-50 p-4">
      <h3 className="text-sm font-medium text-zinc-600">{label}</h3>
      <p className="mt-2 text-base font-semibold text-zinc-500">
        {status}
      </p>
      <p className="mt-1 text-xs text-zinc-500">Database module: {phase}</p>
      {links && (
        <div className="mt-3 flex gap-2">
          {links.map((link) => (
            <Link
              className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              href={link.href}
              key={link.href}
            >
              {link.label}
            </Link>
          ))}
        </div>
      )}
    </Card>
  );
}
