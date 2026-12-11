import { Suspense } from "react";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { requireAdminProfile } from "@/lib/auth/guards";
import { isPhase8Enabled } from "@/lib/phase8/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, PageHeader } from "@/components/ui";

export const instant = false;

export default function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading reports...</p>}>
      <ReportsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ReportsContent({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  await io();
  if (!isPhase8Enabled()) notFound();
  await requireAdminProfile();
  const params = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  const from = params.from ?? monthStart.toISOString().slice(0, 10);
  const to = params.to ?? today;
  const supabase = await createSupabaseServerClient();

  const [timeResult, projectsResult, ticketsResult, workResult] = await Promise.all([
    supabase
      .from("time_entries")
      .select("hours,work_date,project_id,client_id")
      .gte("work_date", from)
      .lte("work_date", to),
    supabase
      .from("projects")
      .select("id,status,client_id"),
    supabase
      .from("tickets")
      .select("id,status,created_at")
      .gte("created_at", `${from}T00:00:00Z`)
      .lte("created_at", `${to}T23:59:59Z`),
    supabase
      .from("work_requests")
      .select("id,status,created_at")
      .gte("created_at", `${from}T00:00:00Z`)
      .lte("created_at", `${to}T23:59:59Z`),
  ]);
  if (timeResult.error) throw timeResult.error;
  if (projectsResult.error) throw projectsResult.error;
  if (ticketsResult.error) throw ticketsResult.error;
  if (workResult.error) throw workResult.error;

  const totalHours = timeResult.data.reduce((sum, row) => sum + Number(row.hours), 0);
  const statusCounts = projectsResult.data.reduce<Record<string, number>>((counts, project) => {
    counts[project.status] = (counts[project.status] ?? 0) + 1;
    return counts;
  }, {});
  const openTickets = ticketsResult.data.filter(
    (ticket) => !["resolved", "closed"].includes(ticket.status)
  ).length;

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Administration"
        title="Operational reports"
        description={`Reporting period: ${from} through ${to}.`}
      />
      <form className="flex flex-wrap items-end gap-3 rounded-lg border border-zinc-200 bg-white p-4" method="get">
        <label className="space-y-1 text-sm">
          <span>From</span>
          <input className="min-h-11 rounded-lg border border-zinc-300 px-3" defaultValue={from} name="from" type="date" />
        </label>
        <label className="space-y-1 text-sm">
          <span>To</span>
          <input className="min-h-11 rounded-lg border border-zinc-300 px-3" defaultValue={to} name="to" type="date" />
        </label>
        <button className="min-h-11 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white" type="submit">
          Update report
        </button>
        <a className="inline-flex min-h-11 items-center rounded-lg border border-zinc-300 px-4 text-sm font-medium" href={`/api/phase8/reports/csv?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`}>
          Export CSV
        </a>
      </form>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-5"><p className="text-sm text-zinc-600">Hours recorded</p><p className="mt-2 text-3xl font-semibold">{totalHours.toLocaleString(undefined, { maximumFractionDigits: 2 })}</p></Card>
        <Card className="p-5"><p className="text-sm text-zinc-600">Open tickets</p><p className="mt-2 text-3xl font-semibold">{openTickets}</p></Card>
        <Card className="p-5"><p className="text-sm text-zinc-600">Projects</p><p className="mt-2 text-3xl font-semibold">{projectsResult.data.length}</p></Card>
        <Card className="p-5"><p className="text-sm text-zinc-600">Work requests</p><p className="mt-2 text-3xl font-semibold">{workResult.data.length}</p></Card>
      </section>
      <Card className="p-5">
        <h2 className="text-lg font-semibold">Project status</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {Object.entries(statusCounts).map(([status, count]) => (
            <li className="flex justify-between border-b border-zinc-100 pb-2" key={status}>
              <span className="capitalize">{status.replaceAll("_", " ")}</span>
              <strong>{count}</strong>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
