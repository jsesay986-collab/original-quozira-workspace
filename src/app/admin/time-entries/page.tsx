import { Suspense } from "react";
import { requireRole } from "@/lib/auth/guards";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { TimeEntryForm } from "./time-entry-form";
import { notFound } from "next/navigation";

export const instant = false;

export const metadata = {
  title: "Time entries | Quozira Workspace",
};

export default function TimeEntriesPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading time entries...</p>}>
      <TimeEntriesContent />
    </Suspense>
  );
}

async function TimeEntriesContent() {
  const actor = await requireRole([
    "super_admin",
    "admin",
    "manager",
    "employee",
  ]);
  if (!isPhase4Enabled()) notFound();
  const canLogTime = actor.role === "manager" || actor.role === "employee";
  const supabase = await createSupabaseServerClient();
  const [
    subscriptionsResult,
    projectsResult,
    entriesResult,
    clientsResult,
    servicesResult,
  ] = await Promise.all([
    supabase
      .from("client_subscriptions")
      .select(
        "id, client_id, service_id, hours_per_month, start_date, end_date, status"
      )
      .order("start_date", { ascending: false }),
    supabase.from("projects").select("id, client_id, name"),
    supabase
      .from("time_entries")
      .select(
        "id, employee_id, client_id, subscription_id, project_id, work_date, hours, description, billable"
      )
      .order("work_date", { ascending: false })
      .limit(100),
    supabase.from("clients").select("id, company_name"),
    supabase.from("services").select("id, name"),
  ]);

  if (subscriptionsResult.error) throw subscriptionsResult.error;
  if (projectsResult.error) throw projectsResult.error;
  if (entriesResult.error) throw entriesResult.error;
  if (clientsResult.error) throw clientsResult.error;
  if (servicesResult.error) throw servicesResult.error;

  const clientById = new Map(
    clientsResult.data.map((client) => [client.id, client.company_name])
  );
  const serviceById = new Map(
    servicesResult.data.map((service) => [service.id, service.name])
  );
  const subscriptionsById = new Map(
    subscriptionsResult.data.map((subscription) => [
      subscription.id,
      subscription,
    ])
  );
  const projectById = new Map(
    projectsResult.data.map((project) => [project.id, project])
  );
  const projects = projectsResult.data.map((project) => {
    const clientName = clientById.get(project.client_id);
    if (!clientName) {
      throw new Error("An accessible project has no visible client company.");
    }

    return { ...project, clientName };
  });
  const availableSubscriptions = subscriptionsResult.data
    .filter((subscription) => subscription.status === "active")
    .map((subscription) => {
      const clientName = clientById.get(subscription.client_id);
      const serviceName = serviceById.get(subscription.service_id);

      if (!clientName || !serviceName) {
        throw new Error(
          "An active subscription has no visible client company or service."
        );
      }

      return {
        id: subscription.id,
        clientName,
        serviceName,
        hoursPerMonth: subscription.hours_per_month,
      };
    });

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Workspace
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">Time entries</h1>
        <p className="max-w-3xl text-sm leading-6 text-zinc-600">
          Log work against an active client subscription. Access to clients and
          entries follows your staff assignments. Client views show monthly
          usage totals, not these descriptions.
        </p>
      </header>

      {canLogTime && (
        <section className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
          <div>
            <h2 className="text-lg font-semibold">Log time</h2>
            <p className="mt-1 text-sm leading-6 text-zinc-600">
              Entries are recorded for your staff account. The selected
              subscription must cover the work date.
            </p>
          </div>
          {availableSubscriptions.length === 0 ? (
            <p className="text-sm text-zinc-600">
              No active assigned subscriptions are available for time entry.
            </p>
          ) : (
            <TimeEntryForm
              projects={projects}
              subscriptions={availableSubscriptions}
            />
          )}
        </section>
      )}

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Recent entries</h2>
        {entriesResult.data.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-sm text-zinc-600">
            No time entries are visible to your account.
          </p>
        ) : (
          <ul className="space-y-3">
            {entriesResult.data.map((entry) => {
              const subscription = subscriptionsById.get(entry.subscription_id);
              const project =
                entry.project_id === null
                  ? null
                  : projectById.get(entry.project_id);
              const clientName = clientById.get(entry.client_id);
              const serviceName = subscription
                ? serviceById.get(subscription.service_id)
                : undefined;

              if (!clientName || !subscription || !serviceName) {
                throw new Error(
                  "A visible time entry is missing its client or subscription."
                );
              }
              if (entry.project_id !== null && !project) {
                throw new Error(
                  "A visible time entry references a project that is not visible."
                );
              }

              return (
                <li
                  className="space-y-2 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm"
                  key={entry.id}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">
                        {clientName} · {serviceName}
                      </p>
                      <p className="mt-1 text-sm text-zinc-600">
                        {entry.work_date}
                        {project ? ` · ${project.name}` : ""}
                      </p>
                    </div>
                    <p className="font-semibold">
                      {entry.hours.toFixed(2)} hours
                    </p>
                  </div>
                  {entry.description && (
                    <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-700">
                      {entry.description}
                    </p>
                  )}
                  <p className="text-xs text-zinc-500">
                    {entry.employee_id === actor.id ? "Your entry" : "Team entry"}
                    {" · "}
                    {entry.billable ? "Billable" : "Non-billable"}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
