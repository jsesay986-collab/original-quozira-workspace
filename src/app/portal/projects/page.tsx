import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireClientProfile } from "@/lib/auth/guards";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import {
  projectStatusLabels,
  taskStatusLabels,
  workPriorityLabels,
} from "@/lib/admin/projects";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";

export const instant = false;

export const metadata = {
  title: "My Projects | Quozira Workspace",
};

export default function PortalProjectsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading projects...</p>}>
      <PortalProjectsContent />
    </Suspense>
  );
}

async function PortalProjectsContent() {
  await requireClientProfile();
  if (!isPhase4Enabled()) notFound();
  const supabase = await createSupabaseServerClient();
  const { data: projects, error: projectError } = await supabase
    .from("projects")
    .select("id, name, description, status, start_date, due_date, progress_percent")
    .order("updated_at", { ascending: false });

  if (projectError) throw projectError;

  const { data: tasks, error: tasksError } =
    projects.length === 0
      ? { data: [], error: null }
      : await supabase
          .from("tasks")
          .select(
            "id, project_id, title, description, status, priority, due_date"
          )
          .eq("client_visible", true)
          .in(
            "project_id",
            projects.map((project) => project.id)
          )
          .order("due_date", { ascending: true });

  if (tasksError) throw tasksError;
  const tasksByProjectId = new Map<string, typeof tasks>();

  for (const task of tasks) {
    const projectTasks = tasksByProjectId.get(task.project_id) ?? [];
    projectTasks.push(task);
    tasksByProjectId.set(task.project_id, projectTasks);
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Client Portal"
        title="My Projects"
        description="Project information is limited to your company. Only tasks your team has explicitly marked client-visible appear here."
      />

      {projects.length === 0 ? (
        <EmptyState
          title="No projects yet"
          description="No projects are currently available for your company."
        />
      ) : (
        <ul className="space-y-5">
          {projects.map((project) => {
            const projectTasks = tasksByProjectId.get(project.id) ?? [];

            return (
              <li
                className="space-y-5"
                key={project.id}
              >
                <Card className="space-y-5">
                  <header className="space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-semibold">{project.name}</h2>
                      <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-zinc-600">
                        <StatusBadge status={projectStatusLabels[project.status]} />
                        <span>{project.progress_percent}% complete</span>
                      </p>
                    </div>
                    <p className="text-sm text-zinc-600">
                      {project.due_date
                        ? `Target date: ${project.due_date}`
                        : "No target date"}
                    </p>
                  </div>
                  {project.description && (
                    <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-700">
                      {project.description}
                    </p>
                  )}
                  {project.start_date && (
                    <p className="text-sm text-zinc-600">
                      Start date: {project.start_date}
                    </p>
                  )}
                  </header>

                <section className="space-y-3">
                  <h3 className="text-sm font-semibold">Client-visible tasks</h3>
                  {projectTasks.length === 0 ? (
                    <p className="text-sm text-zinc-600">
                      There are no client-visible tasks for this project.
                    </p>
                  ) : (
                    <ul className="space-y-3">
                      {projectTasks.map((task) => (
                        <li
                          className="rounded-[var(--brand-radius-md)] border border-[var(--brand-border)] bg-slate-50 p-4 transition-colors hover:bg-slate-100 motion-reduce:transition-none"
                          key={task.id}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <h4 className="font-medium">{task.title}</h4>
                            <p className="text-sm text-zinc-600">
                              {taskStatusLabels[task.status]} ·{" "}
                              {workPriorityLabels[task.priority]}
                            </p>
                          </div>
                          {task.description && (
                            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-zinc-700">
                              {task.description}
                            </p>
                          )}
                          {task.due_date && (
                            <p className="mt-2 text-xs text-zinc-600">
                              Due {task.due_date}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
