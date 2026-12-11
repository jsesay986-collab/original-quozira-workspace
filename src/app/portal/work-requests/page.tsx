import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireClientProfile } from "@/lib/auth/guards";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import {
  workRequestPriorityLabels,
  workRequestStatusLabels,
} from "@/lib/admin/work-requests";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { WorkRequestForm } from "./work-request-form";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";

export const instant = false;

export const metadata = {
  title: "Work Requests | Quozira Workspace",
};

export default function PortalWorkRequestsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading work requests...</p>}>
      <PortalWorkRequestsContent />
    </Suspense>
  );
}

async function PortalWorkRequestsContent() {
  await requireClientProfile();
  if (!isPhase4Enabled()) notFound();
  const supabase = await createSupabaseServerClient();
  const [servicesResult, requestsResult] = await Promise.all([
    supabase
      .from("services")
      .select("id, name")
      .eq("active", true)
      .order("name"),
    supabase
      .from("work_requests")
      .select(
        "id, title, description, service_id, priority, status, converted_project_id, created_at"
      )
      .order("created_at", { ascending: false }),
  ]);

  if (servicesResult.error) throw servicesResult.error;
  if (requestsResult.error) throw requestsResult.error;

  const serviceNameById = new Map(
    servicesResult.data.map((service) => [service.id, service.name])
  );

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Client Portal"
        title="Work Requests"
        description="Submit a request for your company and follow its review status. Requests do not change your service agreement or create charges."
      />

      <Card className="space-y-5">
        <div>
          <h2 className="text-lg font-semibold">Request new work</h2>
          <p className="mt-1 text-sm leading-6 text-zinc-600">
            The optional service list shows active services already available
            to your company. Leave it blank if your request concerns a new
            service.
          </p>
        </div>
        <WorkRequestForm services={servicesResult.data} />
      </Card>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Requests for your company</h2>
        {requestsResult.data.length === 0 ? (
          <EmptyState
            title="No work requests yet"
            description="Your company has not submitted a work request."
          />
        ) : (
          <ul className="space-y-4">
            {requestsResult.data.map((request) => (
              <li
                className="space-y-3"
                key={request.id}
              >
                <Card className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">{request.title}</h3>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <StatusBadge status={workRequestStatusLabels[request.status]} />
                      <span className="text-sm text-zinc-600">
                        {workRequestPriorityLabels[request.priority]}
                      </span>
                    </div>
                  </div>
                  <time
                    className="text-sm text-zinc-500"
                    dateTime={request.created_at}
                  >
                    {new Date(request.created_at).toLocaleDateString()}
                  </time>
                  </div>
                {request.service_id && (
                  <p className="text-sm text-zinc-600">
                    Related service:{" "}
                    {serviceNameById.get(request.service_id) ??
                      "Service selected"}
                  </p>
                )}
                <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-700">
                  {request.description}
                </p>
                {request.converted_project_id && (
                  <p className="text-sm text-zinc-700">
                    A project has been created from this request and will
                    appear in My Projects.
                  </p>
                )}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
