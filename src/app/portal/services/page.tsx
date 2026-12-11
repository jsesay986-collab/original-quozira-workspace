import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireClientProfile } from "@/lib/auth/guards";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import { isStaffWorkTrackingEnabled } from "@/lib/staff-work-tracking/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { LiveRefresh } from "@/components/live-refresh";

export const instant = false;

export const metadata = {
  title: "My Services | Quozira Workspace",
};

export default function PortalServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading services...</p>}>
      <PortalServicesContent searchParams={searchParams} />
    </Suspense>
  );
}

async function PortalServicesContent({
  searchParams,
}: {
  searchParams: Promise<{ month?: string | string[] }>;
}) {
  await requireClientProfile();
  if (!isPhase4Enabled()) notFound();
  await io();
  const query = await searchParams;
  const requestedMonth = Array.isArray(query.month) ? query.month[0] : query.month;
  const currentMonth = new Date().toISOString().slice(0, 7);
  const validMonth =
    requestedMonth === undefined || /^\d{4}-(0[1-9]|1[0-2])$/.test(requestedMonth);
  const month = validMonth && requestedMonth ? requestedMonth : currentMonth;
  const staffWorkTrackingEnabled = isStaffWorkTrackingEnabled();
  const supabase = await createSupabaseServerClient();
  const { data: services, error } = await supabase.rpc(
    "client_monthly_service_usage",
    { target_month: `${month}-01` }
  );

  if (error) throw error;

  return (
    <div className="space-y-8">
      {staffWorkTrackingEnabled &&
        services.some((service) => service.has_active_timer) && (
          <LiveRefresh intervalMs={60_000} />
        )}
      <PageHeader
        eyebrow="Client Portal"
        title="My Services"
        description={
          staffWorkTrackingEnabled
            ? "Review paid service packages and the hours remaining. Monthly allowances reset each month; one-time package hours carry forward until used or the package ends."
            : "Review your active service agreements and monthly hour usage. These figures are usage records, not invoices or charges."
        }
      />

      <Card>
        <form action="/portal/services" className="flex flex-wrap items-end gap-3">
          <div className="space-y-2">
            <label className="block text-sm font-medium" htmlFor="service-month">
              Usage month
            </label>
            <input
              className="min-h-11 rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] bg-white px-3 py-2.5 text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
              defaultValue={month}
              id="service-month"
              name="month"
              type="month"
            />
          </div>
          <button
            className="min-h-11 rounded-[var(--brand-radius-sm)] bg-[var(--brand-blue)] px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-[var(--brand-blue-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] motion-reduce:transition-none"
            type="submit"
          >
            View month
          </button>
        </form>
        {!validMonth && (
          <p className="mt-3 text-sm text-amber-800" role="status">
            The requested month was invalid. Showing the current month instead.
          </p>
        )}
      </Card>

      {services.length === 0 ? (
        <EmptyState
          title="No services for this month"
          description="No active services are available for this month. Contact your Quozira team if you think something is missing."
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {services.map((service) => (
            <li
              className="space-y-3"
              key={service.subscription_id ?? service.service_id}
            >
              <Card className="h-full">
                <h2 className="text-lg font-semibold">{service.service_name}</h2>
                <dl className="mt-4 grid grid-cols-2 gap-4">
                <UsageValue
                  label={
                    service.billing_cycle === "one_time"
                      ? "Purchased hours"
                      : "Monthly hours"
                  }
                  value={service.hours_per_month}
                />
                <UsageValue label="Hours used" value={service.hours_used} />
                <UsageValue
                  label="Hours remaining"
                  value={service.hours_remaining}
                />
                </dl>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Link
        className="inline-flex min-h-11 items-center rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
        href="/portal/work-requests"
      >
        Request new work
      </Link>
    </div>
  );
}

function UsageValue({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
        {label}
      </dt>
      <dd className="mt-1 text-lg font-semibold">
        {value.toLocaleString(undefined, {
          maximumFractionDigits: 2,
          minimumFractionDigits: 0,
        })}
      </dd>
    </div>
  );
}
