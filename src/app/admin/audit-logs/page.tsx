import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { requireAdminProfile } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { LocalDateTime } from "@/components/local-date-time";
import { EmptyState, PageHeader } from "@/components/ui";

export const instant = false;

export const metadata = {
  title: "Audit logs | Quozira Workspace",
};

type AuditLogSearchParams = {
  q?: string | string[];
  page?: string | string[];
};

const filtersSchema = z.object({
  q: z.string().trim().max(100),
  page: z.coerce.number().int().min(1).max(1_000_000),
});

const pageSize = 25;

export default function AuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<AuditLogSearchParams>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading audit logs...</p>}>
      <AuditLogsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AuditLogsContent({
  searchParams,
}: {
  searchParams: Promise<AuditLogSearchParams>;
}) {
  await requireAdminProfile();
  const params = await searchParams;
  const parsedFilters = filtersSchema.safeParse({
    q: params.q ?? "",
    page: params.page ?? "1",
  });

  if (!parsedFilters.success) {
    return (
      <section className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-5">
        <h1 className="text-xl font-semibold">Invalid audit log filters</h1>
        <p className="text-sm text-amber-900">
          The search or page value is invalid. Clear the filters and try again.
        </p>
        <Link
          className="inline-flex rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white"
          href="/admin/audit-logs"
        >
          Clear filters
        </Link>
      </section>
    );
  }

  const { q, page } = parsedFilters.data;
  const supabase = await createSupabaseServerClient();
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  let query = supabase
    .from("audit_logs")
    .select(
      "id, actor_id, action, entity_type, entity_id, created_at",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (q) {
    const escapedSearch = q.replace(/[\\%_]/g, "\\$&");
    query = query.ilike("action", `%${escapedSearch}%`);
  }

  const { data, error, count } = await query;

  if (error) {
    throw error;
  }

  if (count === null) {
    throw new Error("Supabase returned no count for the audit log list.");
  }

  const pageCount = Math.max(1, Math.ceil(count / pageSize));

  if (page > pageCount && count > 0) {
    redirect(buildPageHref(q, pageCount));
  }

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Administration"
        title="Audit logs"
        description="Read-only record of Workspace security and administrative events. Times are shown in your browser's timezone."
      />

      <form
        action="/api/admin/export"
        className="grid gap-3 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:grid-cols-[1fr_1fr_auto]"
        method="get"
      >
        <input name="type" type="hidden" value="audit_logs" />
        <label className="space-y-2 text-sm font-medium">
          From
          <input
            className="block min-h-11 w-full rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
            name="from"
            required
            type="date"
          />
        </label>
        <label className="space-y-2 text-sm font-medium">
          Through
          <input
            className="block min-h-11 w-full rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
            name="through"
            required
            type="date"
          />
        </label>
        <button className="min-h-11 self-end rounded-[var(--brand-radius-sm)] bg-[var(--brand-blue)] px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-[var(--brand-blue-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] motion-reduce:transition-none">
          Download audit log CSV
        </button>
      </form>

      <form
        action="/admin/audit-logs"
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
        method="get"
      >
        <div className="w-full space-y-2 sm:max-w-md">
          <label className="block text-sm font-medium" htmlFor="audit-search">
            Search by action
          </label>
          <input
            className="min-h-11 w-full rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] bg-white px-3 py-2.5 text-slate-950 outline-none focus-visible:border-[var(--brand-blue)] focus-visible:ring-2 focus-visible:ring-blue-100"
            id="audit-search"
            maxLength={100}
            name="q"
            type="search"
            defaultValue={q}
          />
        </div>
        <button
          className="min-h-11 rounded-[var(--brand-radius-sm)] bg-[var(--brand-blue)] px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-[var(--brand-blue-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] motion-reduce:transition-none"
          type="submit"
        >
          Search
        </button>
        {q && (
          <Link
            className="rounded-lg px-4 py-2.5 text-center text-sm font-medium text-zinc-700 underline underline-offset-4"
            href="/admin/audit-logs"
          >
            Clear
          </Link>
        )}
      </form>

      <section
        aria-label="Audit log results"
        className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm"
      >
        <div className="flex flex-col gap-1 border-b border-zinc-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-semibold">Recorded events</h2>
          <p className="text-sm text-zinc-600">
            {count.toLocaleString()} {count === 1 ? "event" : "events"}
          </p>
        </div>
        {data.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title={q ? "No matching audit events" : "No audit events yet"}
              description={
                q
                  ? "Try a different action name or clear the search."
                  : "Security and administrative events will appear here when recorded."
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] divide-y divide-zinc-200 text-left text-sm">
              <thead className="bg-zinc-50 text-xs uppercase tracking-wide text-zinc-600">
                <tr>
                  <th className="px-5 py-3 font-medium" scope="col">
                    Time
                  </th>
                  <th className="px-5 py-3 font-medium" scope="col">
                    Action
                  </th>
                  <th className="px-5 py-3 font-medium" scope="col">
                    Entity
                  </th>
                  <th className="px-5 py-3 font-medium" scope="col">
                    Actor ID
                  </th>
                  <th className="px-5 py-3 font-medium" scope="col">
                    Entity ID
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {data.map((event) => (
                  <tr className="transition-colors hover:bg-slate-50" key={event.id}>
                    <td className="whitespace-nowrap px-5 py-4 text-zinc-700">
                      <LocalDateTime value={event.created_at} />
                    </td>
                    <td className="px-5 py-4 font-medium text-zinc-950">
                      {event.action}
                    </td>
                    <td className="px-5 py-4 text-zinc-700">
                      {event.entity_type}
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-zinc-600">
                      {event.actor_id ?? "System"}
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-zinc-600">
                      {event.entity_id ?? "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <nav
        aria-label="Audit log pages"
        className="flex items-center justify-between gap-4"
      >
        <p className="text-sm text-zinc-600">
          Page {page} of {pageCount}
        </p>
        <div className="flex gap-2">
          {page > 1 && (
            <Link
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium hover:bg-zinc-50"
              href={buildPageHref(q, page - 1)}
            >
              Previous
            </Link>
          )}
          {page < pageCount && (
            <Link
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium hover:bg-zinc-50"
              href={buildPageHref(q, page + 1)}
            >
              Next
            </Link>
          )}
        </div>
      </nav>
    </div>
  );
}

function buildPageHref(query: string, page: number) {
  const params = new URLSearchParams();

  if (query) {
    params.set("q", query);
  }

  params.set("page", String(page));

  return `/admin/audit-logs?${params.toString()}`;
}
