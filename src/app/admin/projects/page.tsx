import Link from "next/link";
import { Suspense } from "react";
import { requireRole } from "@/lib/auth/guards";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import { projectStatusLabels } from "@/lib/admin/projects";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ProjectForm } from "./project-forms";
import { notFound } from "next/navigation";

export const instant = false;

export const metadata = {
  title: "Projects | Quozira Workspace",
};

export default function ProjectsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading projects...</p>}>
      <ProjectsContent />
    </Suspense>
  );
}

async function ProjectsContent() {
  const actor = await requireRole([
    "super_admin",
    "admin",
    "manager",
    "employee",
  ]);
  if (!isPhase4Enabled()) notFound();
  const supabase = await createSupabaseServerClient();
  const [clientsResult, detailsResult, projectsResult] = await Promise.all([
    supabase.from("clients").select("id, company_name").order("company_name"),
    supabase.from("client_staff_details").select("client_id, status"),
    supabase
      .from("projects")
      .select(
        "id, client_id, name, status, progress_percent, start_date, due_date"
      )
      .order("updated_at", { ascending: false }),
  ]);

  if (clientsResult.error || detailsResult.error || projectsResult.error) {
    const failedCodes = [
      clientsResult.error?.code,
      detailsResult.error?.code,
      projectsResult.error?.code,
    ].filter(Boolean);
    console.error("Projects page data unavailable", {
      codes: failedCodes,
    });
    return (
      <div className="space-y-8">
        <header className="space-y-2">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
            Workspace
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">Projects</h1>
        </header>
        <section
          className="rounded-2xl border border-amber-200 bg-amber-50 p-6"
          role="alert"
        >
          <h2 className="font-semibold text-amber-950">
            Projects unavailable
          </h2>
          <p className="mt-2 text-sm leading-6 text-amber-900">
            The hosted project tables or project permissions could not be read.
            No project data was changed.
          </p>
        </section>
      </div>
    );
  }

  const clientById = new Map(
    clientsResult.data.map((client) => [client.id, client.company_name])
  );
  const statusByClientId = new Map(
    detailsResult.data.map((details) => [details.client_id, details.status])
  );
  const activeClients = clientsResult.data
    .filter((client) => statusByClientId.get(client.id) === "active")
    .map((client) => ({ id: client.id, companyName: client.company_name }));
  const canCreate = actor.role === "super_admin" || actor.role === "admin";
  const showCreate = canCreate || actor.role === "manager";

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Workspace
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">Projects</h1>
        <p className="max-w-3xl text-sm leading-6 text-zinc-600">
          Projects and tasks are scoped to assigned clients. Only tasks
          explicitly marked client-visible appear in the Client Portal.
        </p>
      </header>

      {showCreate && (
        <section className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
          <div>
            <h2 className="text-lg font-semibold">Create a project</h2>
            <p className="mt-1 text-sm leading-6 text-zinc-600">
              Projects are created only for active client companies available
              to your account. Assign a project manager from the project detail
              page.
            </p>
          </div>
          {activeClients.length === 0 ? (
            <p className="text-sm text-zinc-600">
              No active client companies are available for project creation.
            </p>
          ) : (
            <ProjectForm clients={activeClients} />
          )}
        </section>
      )}

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Project list</h2>
        {projectsResult.data.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-sm text-zinc-600">
            No projects are visible to your account.
          </p>
        ) : (
          <ul className="space-y-3">
            {projectsResult.data.map((project) => {
              const clientName = clientById.get(project.client_id);
              if (!clientName) return null;

              return (
                <li
                  className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between"
                  key={project.id}
                >
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                      {clientName}
                    </p>
                    <h3 className="mt-1 font-semibold">{project.name}</h3>
                    <p className="mt-1 text-sm text-zinc-600">
                      {projectStatusLabels[project.status]} ·{" "}
                      {project.progress_percent}% complete
                    </p>
                  </div>
                  <Link
                    className="inline-flex min-h-11 items-center justify-center rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
                    href={`/admin/projects/${project.id}`}
                  >
                    View project
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
