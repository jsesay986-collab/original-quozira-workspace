import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { requireStaffProfile } from "@/lib/auth/guards";
import { clientStatuses, getClientCompanyPage } from "@/lib/clients/data";
import type { ClientCompanyStatus } from "@/lib/supabase/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";

export const instant = false;

export const metadata = {
  title: "Clients | Quozira Workspace",
};

type ClientSearchParams = {
  q?: string | string[];
  status?: string | string[];
  page?: string | string[];
};

const filtersSchema = z.object({
  q: z.string().trim().max(100),
  status: z.enum(["lead", "active", "paused", "ended"]).optional(),
  page: z.coerce.number().int().min(1).max(1_000_000),
});

const pageSize = 20;

export default function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<ClientSearchParams>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading clients...</p>}>
      <ClientsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ClientsContent({
  searchParams,
}: {
  searchParams: Promise<ClientSearchParams>;
}) {
  const profile = await requireStaffProfile();
  const params = await searchParams;
  const parsed = filtersSchema.safeParse({
    q: params.q ?? "",
    status: params.status || undefined,
    page: params.page ?? "1",
  });

  if (!parsed.success) {
    return (
      <section className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-5">
        <h1 className="text-xl font-semibold">Invalid client filters</h1>
        <p className="text-sm text-amber-900">
          Clear the search, status or page filter and try again.
        </p>
        <Link
          className="inline-flex rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white"
          href="/admin/clients"
        >
          Clear filters
        </Link>
      </section>
    );
  }

  const { q, status, page } = parsed.data;
  const supabase = await createSupabaseServerClient();
  const from = (page - 1) * pageSize;
  const { data, count } = await getClientCompanyPage(supabase, {
    search: q,
    status,
    from,
    to: from + pageSize - 1,
  });
  const pageCount = Math.max(1, Math.ceil(count / pageSize));

  if (page > pageCount && count > 0) {
    redirect(buildPageHref(q, status, pageCount));
  }

  const canCreate = profile.role === "super_admin" || profile.role === "admin";

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Administration"
        title="Clients"
        description="Client company access follows your staff assignments. Company statuses are internal workspace information."
        actions={
          canCreate ? (
            <div className="flex flex-col gap-2 sm:flex-row">
            <Link
              className="inline-flex min-h-11 justify-center rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] bg-white px-4 py-2.5 text-sm font-medium text-slate-800 shadow-sm transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] motion-reduce:transition-none"
              href="/api/admin/export?type=clients"
            >
              Export clients CSV
            </Link>
            <Link
              className="inline-flex min-h-11 justify-center rounded-[var(--brand-radius-sm)] bg-[var(--brand-blue)] px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-[var(--brand-blue-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] motion-reduce:transition-none"
              href="/admin/clients/new"
            >
              Add company
            </Link>
            </div>
          ) : undefined
        }
      />

      <form
        action="/admin/clients"
        className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_auto]"
        method="get"
      >
        <div className="space-y-2">
          <label className="block text-sm font-medium" htmlFor="client-search">
            Search company name
          </label>
          <input
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 outline-none focus:border-zinc-700 focus:ring-2 focus:ring-zinc-200"
            id="client-search"
            maxLength={100}
            name="q"
            type="search"
            defaultValue={q}
          />
        </div>
        <div className="space-y-2">
          <label className="block text-sm font-medium" htmlFor="client-status">
            Company status
          </label>
          <select
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 outline-none focus:border-zinc-700 focus:ring-2 focus:ring-zinc-200"
            defaultValue={status ?? ""}
            id="client-status"
            name="status"
          >
            <option value="">All statuses</option>
            {clientStatuses.map((clientStatus) => (
              <option key={clientStatus} value={clientStatus}>
                {formatStatus(clientStatus)}
              </option>
            ))}
          </select>
        </div>
        <button
          className="self-end rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
          type="submit"
        >
          Apply filters
        </button>
      </form>

      <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <div className="flex flex-col gap-1 border-b border-zinc-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-semibold">Client companies</h2>
          <p className="text-sm text-zinc-600">
            {count.toLocaleString()} {count === 1 ? "company" : "companies"}
          </p>
        </div>
        {data.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title={q || status ? "No matching companies" : "No client companies yet"}
              description={
                q || status
                  ? "Try changing or clearing the search and status filters."
                  : "Client companies will appear here after they have been added to the workspace."
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] divide-y divide-zinc-200 text-left text-sm">
              <thead className="bg-zinc-50 text-xs uppercase tracking-wide text-zinc-600">
                <tr>
                  <th className="px-5 py-3 font-medium" scope="col">
                    Company
                  </th>
                  <th className="px-5 py-3 font-medium" scope="col">
                    Status
                  </th>
                  <th className="px-5 py-3 font-medium" scope="col">
                    Billing email
                  </th>
                  <th className="px-5 py-3 font-medium" scope="col">
                    Country
                  </th>
                  <th className="px-5 py-3 font-medium" scope="col">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {data.map((company) => (
                  <tr className="transition-colors hover:bg-slate-50" key={company.id}>
                    <td className="px-5 py-4">
                      <Link
                        className="font-medium text-zinc-950 underline-offset-4 hover:underline"
                        href={`/admin/clients/${company.id}`}
                      >
                        {company.company_name}
                      </Link>
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge status={formatStatus(company.client_staff_details.status)} />
                    </td>
                    <td className="px-5 py-4 text-zinc-700">
                      {company.billing_email ?? "Not provided"}
                    </td>
                    <td className="px-5 py-4 text-zinc-700">
                      {company.country ?? "Not provided"}
                    </td>
                    <td className="px-5 py-4">
                      <Link
                        className="font-medium text-zinc-700 underline underline-offset-4"
                        href={`/admin/clients/${company.id}`}
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <nav
        aria-label="Client company pages"
        className="flex items-center justify-between gap-4"
      >
        <p className="text-sm text-zinc-600">
          Page {page} of {pageCount}
        </p>
        <div className="flex gap-2">
          {page > 1 && (
            <Link
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium hover:bg-zinc-50"
              href={buildPageHref(q, status, page - 1)}
            >
              Previous
            </Link>
          )}
          {page < pageCount && (
            <Link
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium hover:bg-zinc-50"
              href={buildPageHref(q, status, page + 1)}
            >
              Next
            </Link>
          )}
        </div>
      </nav>
    </div>
  );
}

function formatStatus(status: ClientCompanyStatus) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function buildPageHref(
  search: string,
  status: ClientCompanyStatus | undefined,
  page: number
) {
  const params = new URLSearchParams();
  if (search) params.set("q", search);
  if (status) params.set("status", status);
  params.set("page", String(page));
  return `/admin/clients?${params.toString()}`;
}
