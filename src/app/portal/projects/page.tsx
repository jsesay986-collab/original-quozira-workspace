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
    .eq("client_visible", true)
    .order("updated_at", { ascending: false });

  if (projectError) throw projectError;

  const { data: tasks, error: tasksError } =
    projects.length === 0
      ? { data: [], error: null }
      : await supabase
          .from("tasks")
          .select(
            "id, project_id, title, description, status, priority, due_date, recurrence_rule"
          )
          .eq("client_visible", true)
          .in(
            "project_id",
            projects.map((project) => project.id)
          )
          .order("due_date", { ascending: true });

  if (tasksError) throw tasksError;

  const projectIds = projects.map((project) => project.id);
  const taskIds = tasks.map((task) => task.id);
  const [milestonesResult, checklistsResult, commentsResult] =
    projectIds.length === 0
      ? [
          { data: [], error: null },
          { data: [], error: null },
          { data: [], error: null },
        ]
      : await Promise.all([
          supabase
            .from("project_milestones")
            .select("id,project_id,name,description,due_date,status")
            .in("project_id", projectIds)
            .order("due_date", { ascending: true }),
          taskIds.length === 0
            ? Promise.resolve({ data: [], error: null })
            : supabase
                .from("task_checklist_items")
                .select("id,task_id,title,completed")
                .in("task_id", taskIds)
                .order("sort_order"),
          taskIds.length === 0
            ? Promise.resolve({ data: [], error: null })
            : supabase
                .from("task_comments")
                .select("id,task_id,body,client_visible,created_at")
                .in("task_id", taskIds)
                .order("created_at", { ascending: true }),
        ]);

  if (milestonesResult.error) throw milestonesResult.error;
  if (checklistsResult.error) throw checklistsResult.error;
  if (commentsResult.error) throw commentsResult.error;
  const tasksByProjectId = new Map<string, typeof tasks>();

  for (const task of tasks) {
    const projectTasks = tasksByProjectId.get(task.project_id) ?? [];
    projectTasks.push(task);
    tasksByProjectId.set(task.project_id, projectTasks);
  }

  const milestonesByProjectId = new Map<string, typeof milestonesResult.data>();
  for (const milestone of milestonesResult.data) {
    const projectMilestones =
      milestonesByProjectId.get(milestone.project_id) ?? [];
    projectMilestones.push(milestone);
    milestonesByProjectId.set(milestone.project_id, projectMilestones);
  }

  const checklistByTaskId = new Map<string, typeof checklistsResult.data>();
  for (const item of checklistsResult.data) {
    const items = checklistByTaskId.get(item.task_id) ?? [];
    items.push(item);
    checklistByTaskId.set(item.task_id, items);
  }

  const commentsByTaskId = new Map<string, typeof commentsResult.data>();
  for (const comment of commentsResult.data) {
    const comments = commentsByTaskId.get(comment.task_id) ?? [];
    comments.push(comment);
    commentsByTaskId.set(comment.task_id, comments);
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Client Portal"
        title="My Projects"
        description="Only projects and tasks explicitly marked client-visible appear here."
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
            const projectMilestones =
              milestonesByProjectId.get(project.id) ?? [];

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
                  {projectMilestones.length > 0 && (
                    <section className="space-y-2">
                      <h3 className="text-sm font-semibold">Milestones</h3>
                      <ul className="space-y-2">
                        {projectMilestones.map((milestone) => (
                          <li
                            className="flex flex-wrap justify-between gap-2 rounded-lg border border-zinc-200 p-3 text-sm"
                            key={milestone.id}
                          >
                            <span className="font-medium">{milestone.name}</span>
                            <span className="text-zinc-600">
                              {milestone.status}
                              {milestone.due_date ? ` · Due ${milestone.due_date}` : ""}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                <section className="space-y-3">
                  <h3 className="text-sm font-semibold">Client-visible tasks</h3>
                  {projectTasks.length === 0 ? (
                    <p className="text-sm text-zinc-600">
                      There are no client-visible tasks for this project.
                    </p>
                  ) : (
                    <ul className="space-y-3">
                      {projectTasks.map((task) => {
                        const checklistItems =
                          checklistByTaskId.get(task.id) ?? [];
                        const taskComments =
                          commentsByTaskId.get(task.id) ?? [];
                        return (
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
                          {task.recurrence_rule && (
                            <p className="mt-1 text-xs text-zinc-600">
                              Recurrence: {task.recurrence_rule}
                            </p>
                          )}
                          {checklistItems.length > 0 && (
                            <ul className="mt-3 space-y-1 text-sm">
                              {checklistItems.map((item) => (
                                <li key={item.id}>
                                  {item.completed ? "✓" : "○"} {item.title}
                                </li>
                              ))}
                            </ul>
                          )}
                          {taskComments.length > 0 && (
                            <div className="mt-3 space-y-2">
                              {taskComments.map((comment) => (
                                <p
                                  className="rounded-lg border border-zinc-200 p-3 text-sm"
                                  key={comment.id}
                                >
                                  {comment.body}
                                </p>
                              ))}
                            </div>
                          )}
                        </li>
                        );
                      })}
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
