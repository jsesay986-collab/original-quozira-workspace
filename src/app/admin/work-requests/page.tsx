import { Suspense } from "react";
import { requireRole } from "@/lib/auth/guards";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import {
  workRequestPriorityLabels,
  workRequestStatusLabels,
} from "@/lib/admin/work-requests";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { WorkRequestReviewForm } from "./review-form";
import { notFound } from "next/navigation";

export const instant = false;

export const metadata = {
  title: "Work Requests | Quozira Workspace",
};

export default function AdminWorkRequestsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading requests...</p>}>
      <AdminWorkRequestsContent />
    </Suspense>
  );
}

async function AdminWorkRequestsContent() {
  await requireRole(["super_admin", "admin", "manager"]);
  if (!isPhase4Enabled()) notFound();
  const supabase = await createSupabaseServerClient();
  const [requestsResult, clientsResult, servicesResult] = await Promise.all([
    supabase
      .from("work_requests")
      .select(
        "id, client_id, title, description, service_id, priority, status, converted_project_id, created_at"
      )
      .order("created_at", { ascending: false }),
    supabase.from("clients").select("id, company_name"),
    supabase.from("services").select("id, name"),
  ]);

  if (requestsResult.error) throw requestsResult.error;
  if (clientsResult.error) throw clientsResult.error;
  if (servicesResult.error) throw servicesResult.error;

  const clientById = new Map(
    clientsResult.data.map((client) => [client.id, client.company_name])
  );
  const serviceNameById = new Map(
    servicesResult.data.map((service) => [service.id, service.name])
  );

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Workspace
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">Work Requests</h1>
        <p className="max-w-3xl text-sm leading-6 text-zinc-600">
          Review requests for clients you administer or manage. Accept a
          request before converting it; conversion creates and links a planned
          project atomically.
        </p>
      </header>

      {requestsResult.data.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-sm text-zinc-600">
          No work requests are visible to your account.
        </p>
      ) : (
        <ul className="space-y-4">
          {requestsResult.data.map((request) => {
            const clientName = clientById.get(request.client_id);
            if (!clientName) {
              throw new Error(
                "A visible work request has no visible client company."
              );
            }

            return (
              <li
                className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6"
                key={request.id}
              >
                <header className="space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                        {clientName}
                      </p>
                      <h2 className="mt-1 text-lg font-semibold">
                        {request.title}
                      </h2>
                    </div>
                    <time
                      className="text-sm text-zinc-500"
                      dateTime={request.created_at}
                    >
                      {new Date(request.created_at).toLocaleDateString()}
                    </time>
                  </div>
                  <p className="text-sm text-zinc-600">
                    {workRequestStatusLabels[request.status]} ·{" "}
                    {workRequestPriorityLabels[request.priority]}
                    {request.service_id
                      ? ` · ${serviceNameById.get(request.service_id) ?? "Related service"}`
                      : ""}
                  </p>
                </header>
                <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-700">
                  {request.description}
                </p>
                <WorkRequestReviewForm
                  request={{
                    id: request.id,
                    status: request.status,
                    convertedProjectId: request.converted_project_id,
                  }}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
