import Link from "next/link";
import { io } from "next/cache";
import { requireAdminProfile } from "@/lib/auth/guards";
import { currentMonth, getMonthRange } from "@/lib/finance/data";
import { Card, PageHeader } from "@/components/ui";

export const instant = false;

export const metadata = {
  title: "Backups & exports | Quozira Workspace",
};

export default async function AdminBackupsPage() {
  await io();
  await requireAdminProfile();
  const defaultRange = getMonthRange(currentMonth());

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Administration"
        title="Backups & exports"
        description="Download sensitive Workspace snapshots. These CSV files are backup copies for review and reconciliation, not automatic database restores."
      />

      <Card className="border-amber-200 bg-amber-50 p-5">
        <h2 className="font-semibold text-amber-950">Confirm the Supabase backup plan</h2>
        <p className="mt-2 text-sm leading-6 text-amber-900">
          Backup coverage has not been confirmed in the dashboard. Check the project&apos;s plan,
          scheduled-backup retention and optional point-in-time recovery window before relying on
          restoration. Keep encrypted CSV copies outside this repository; database and Storage
          objects are not included in CSV exports.
        </p>
      </Card>

      <section className="grid gap-5 lg:grid-cols-2">
        <Card className="space-y-4 p-5">
          <h2 className="text-lg font-semibold">Client companies</h2>
          <p className="text-sm leading-6 text-zinc-600">
            Export company names, billing details, status, account manager and timestamps.
          </p>
          <Link
            className="inline-flex min-h-11 items-center rounded-lg bg-[var(--brand-blue)] px-4 text-sm font-medium text-white hover:bg-[var(--brand-blue-hover)]"
            href="/api/admin/export?type=clients"
          >
            Download clients CSV
          </Link>
        </Card>

        <Card className="space-y-4 p-5">
          <h2 className="text-lg font-semibold">Audit logs</h2>
          <p className="text-sm leading-6 text-zinc-600">
            Export recorded security and administrative events for a date range.
          </p>
          <form action="/api/admin/export" className="space-y-3" method="get">
            <input name="type" type="hidden" value="audit_logs" />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-2 text-sm font-medium">
                From
                <input
                  className="min-h-11 w-full rounded-lg border border-[var(--brand-border)] px-3"
                  defaultValue={defaultRange.from}
                  name="from"
                  required
                  type="date"
                />
              </label>
              <label className="space-y-2 text-sm font-medium">
                Through
                <input
                  className="min-h-11 w-full rounded-lg border border-[var(--brand-border)] px-3"
                  defaultValue={defaultRange.through}
                  name="through"
                  required
                  type="date"
                />
              </label>
            </div>
            <button
              className="min-h-11 rounded-lg bg-[var(--brand-blue)] px-4 text-sm font-medium text-white hover:bg-[var(--brand-blue-hover)]"
              type="submit"
            >
              Download audit logs CSV
            </button>
          </form>
        </Card>
      </section>

      <Card className="space-y-4 p-5">
        <h2 className="text-lg font-semibold">Payments, expenses and categories</h2>
        <p className="text-sm leading-6 text-zinc-600">
          Use the finance CSV export page for accounting records. Each download is audit-logged
          and uses spreadsheet-formula protection.
        </p>
        <Link
          className="inline-flex min-h-11 items-center rounded-lg border border-[var(--brand-border)] bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50"
          href="/finance/export"
        >
          Open finance CSV exports
        </Link>
      </Card>

      <Card className="space-y-2 p-5">
        <h2 className="text-lg font-semibold">Safe storage instructions</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm leading-6 text-zinc-600">
          <li>Download to an owner-controlled device, outside the repository.</li>
          <li>Keep two encrypted copies in separate locations.</li>
          <li>Do not email exports as ordinary attachments or use public links.</li>
          <li>CSV exports do not contain receipt files, profile photos or credentials.</li>
        </ul>
      </Card>
    </div>
  );
}
