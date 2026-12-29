import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireRole } from "@/lib/auth/guards";
import { isClientProjectSpaceEnabled } from "@/lib/project-space/availability";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import {
  projectStatusLabels,
  taskStatusLabels,
  workPriorityLabels,
} from "@/lib/admin/projects";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  ProjectForm,
  ProjectMemberEndForm,
  ProjectMemberForm,
  TaskForm,
  MilestoneForm,
  TaskChecklistForm,
  TaskChecklistToggleForm,
  TaskDependencyForm,
  TaskCommentForm,
} from "../project-forms";

export const instant = false;

export const metadata = {
  title: "Project | Quozira Workspace",
};

export default function ProjectPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading project...</p>}>
      <ProjectContent params={params} />
    </Suspense>
  );
}

async function ProjectContent({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  await requireRole([
    "super_admin",
    "admin",
    "manager",
    "employee",
  ]);
  if (!isPhase4Enabled()) notFound();
  const supabase = await createSupabaseServerClient();
  const { data: project, error: projectError } = await supabase
    .from("projects")
    .select(
      "id, client_id, name, description, status, manager_id, start_date, due_date, client_visible, progress_percent, project_code, budget_total, revenue_expected, cost_incurred"
    )
    .eq("id", projectId)
    .maybeSingle();

  if (projectError) throw projectError;
  if (!project) notFound();

  const { data: canManageProject, error: permissionError } =
    await supabase.rpc("can_manage_project", {
      target_project_id: project.id,
    });

  if (permissionError) throw permissionError;

  const [tasksResult, companyResult, staffResult, membersResult, milestonesResult] =
    await Promise.all([
      supabase
        .from("tasks")
        .select(
          "id, project_id, title, description, status, priority, assignee_id, due_date, client_visible, recurrence_rule, recurrence_end_date"
        )
        .eq("project_id", project.id)
        .order("due_date", { ascending: true }),
      supabase
        .from("clients")
        .select("id, company_name")
        .eq("id", project.client_id)
        .maybeSingle(),
      canManageProject
        ? supabase.rpc("list_project_staff", {
            target_client_id: project.client_id,
          })
        : Promise.resolve({ data: [], error: null }),
      canManageProject
        ? supabase
            .from("project_members")
            .select("id, user_id, ended_at")
            .eq("project_id", project.id)
            .order("created_at", { ascending: true })
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from("project_milestones")
        .select("id,name,description,due_date,status")
        .eq("project_id", project.id)
        .order("due_date", { ascending: true }),
    ]);

  if (tasksResult.error) throw tasksResult.error;
  if (companyResult.error) throw companyResult.error;
  if (staffResult.error) throw staffResult.error;
  if (membersResult.error) throw membersResult.error;
  if (milestonesResult.error) throw milestonesResult.error;
  if (!companyResult.data) notFound();

  const taskIds = tasksResult.data.map((task) => task.id);
  const [checklistsResult, dependenciesResult, commentsResult] =
    taskIds.length === 0
      ? [
          { data: [], error: null },
          { data: [], error: null },
          { data: [], error: null },
        ]
      : await Promise.all([
          supabase
            .from("task_checklist_items")
            .select("id,task_id,title,completed,sort_order,completed_by,completed_at")
            .in("task_id", taskIds)
            .order("sort_order"),
          supabase
            .from("task_dependencies")
            .select("id,task_id,depends_on_task_id")
            .in("task_id", taskIds),
          supabase
            .from("task_comments")
            .select("id,task_id,author_id,body,client_visible,created_at")
            .in("task_id", taskIds)
            .order("created_at", { ascending: true }),
        ]);
  if (checklistsResult.error) throw checklistsResult.error;
  if (dependenciesResult.error) throw dependenciesResult.error;
  if (commentsResult.error) throw commentsResult.error;

  const staff = staffResult.data.map((person) => {
    if (person.role !== "manager" && person.role !== "employee") {
      throw new Error("The project staff lookup returned an unsupported role.");
    }

    return {
      id: person.id,
      fullName: person.full_name,
      role: person.role,
      jobTitle: person.job_title,
    };
  });
  const activeMemberIds = new Set(
    membersResult.data
      .filter((member) => member.ended_at === null)
      .map((member) => member.user_id)
  );
  const activeMembers = staff.filter((person) =>
    activeMemberIds.has(person.id)
  );
  const staffById = new Map(staff.map((person) => [person.id, person]));
  const manager = project.manager_id
    ? staffById.get(project.manager_id)
    : undefined;

  if (canManageProject && activeMembers.length !== activeMemberIds.size) {
    throw new Error(
      "An active project member is no longer available in the assigned staff list."
    );
  }

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <Link
          className="inline-flex min-h-11 items-center text-sm font-medium text-zinc-700 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          href="/admin/projects"
        >
          Back to projects
        </Link>
        {isClientProjectSpaceEnabled() && canManageProject && (
          <Link
            className="ml-4 inline-flex min-h-11 items-center text-sm font-medium text-zinc-700 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            href={`/admin/projects/${project.id}/space`}
          >
            Client Project Space
          </Link>
        )}
        <p className="pt-3 text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          {companyResult.data.company_name}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">{project.name}</h1>
        <p className="text-sm text-zinc-600">
          {projectStatusLabels[project.status]} · {project.progress_percent}%
          complete
          {manager
            ? ` · Manager: ${manager.fullName ?? manager.jobTitle ?? "Assigned"}`
            : ""}
        </p>
      </header>

      {canManageProject && (
        <>
          <section className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-semibold">Project details</h2>
            <ProjectForm
              project={{
                id: project.id,
                name: project.name,
                description: project.description,
                status: project.status,
                managerId: project.manager_id,
                startDate: project.start_date,
                dueDate: project.due_date,
                clientVisible: project.client_visible,
                progressPercent: project.progress_percent,
                projectCode: project.project_code,
                budgetTotal: project.budget_total,
                revenueExpected: project.revenue_expected,
                costIncurred: project.cost_incurred,
              }}
              staff={staff}
            />
          </section>

          <section className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
            <div>
              <h2 className="text-lg font-semibold">Milestones</h2>
              <p className="mt-1 text-sm leading-6 text-zinc-600">
                Track major project dates and delivery checkpoints.
              </p>
            </div>
            <MilestoneForm projectId={project.id} />
            {milestonesResult.data.length === 0 ? (
              <p className="text-sm text-zinc-600">No milestones have been added.</p>
            ) : (
              <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200">
                {milestonesResult.data.map((milestone) => (
                  <li className="flex flex-wrap items-start justify-between gap-3 p-4" key={milestone.id}>
                    <div>
                      <p className="font-medium">{milestone.name}</p>
                      {milestone.description && (
                        <p className="mt-1 text-sm text-zinc-600">{milestone.description}</p>
                      )}
                    </div>
                    <p className="text-sm text-zinc-600">
                      {milestone.status}
                      {milestone.due_date ? ` · Due ${milestone.due_date}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
            <div>
              <h2 className="text-lg font-semibold">Project team</h2>
              <p className="mt-1 text-sm leading-6 text-zinc-600">
                Only active staff assigned to this client can join the project.
                Ended memberships are retained for history.
              </p>
            </div>
            {staff.length === 0 ? (
              <p className="text-sm text-zinc-600">
                No active staff are assigned to this client, so nobody can be
                added to the project yet.
              </p>
            ) : (
              <ProjectMemberForm projectId={project.id} staff={staff} />
            )}
            {membersResult.data.length === 0 ? (
              <p className="text-sm text-zinc-600">
                No project team members have been added.
              </p>
            ) : (
              <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200">
                {membersResult.data.map((member) => {
                  const person = staffById.get(member.user_id);
                  return (
                    <li
                      className="flex flex-wrap items-center justify-between gap-3 p-4"
                      key={member.id}
                    >
                      <div>
                        <p className="font-medium">
                          {person
                            ? person.fullName ??
                              person.jobTitle ??
                              (person.role === "manager"
                                ? "Manager"
                                : "Employee")
                            : "Former assigned staff member"}
                        </p>
                        <p className="text-sm text-zinc-600">
                          {member.ended_at === null ? "Active" : "Membership ended"}
                        </p>
                      </div>
                      <ProjectMemberEndForm
                        member={{
                          id: member.id,
                          userId: member.user_id,
                          endedAt: member.ended_at,
                        }}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
            <div>
              <h2 className="text-lg font-semibold">Add a task</h2>
              <p className="mt-1 text-sm leading-6 text-zinc-600">
                Tasks assigned to staff are visible only to that staff member
                and project managers unless marked client-visible.
              </p>
            </div>
            <TaskForm members={activeMembers} projectId={project.id} />
          </section>
        </>
      )}

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Tasks</h2>
        {tasksResult.data.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-sm text-zinc-600">
            No tasks are visible for this project.
          </p>
        ) : (
          <ul className="space-y-3">
            {tasksResult.data.map((task) => {
              const assignee = task.assignee_id
                ? staffById.get(task.assignee_id)
                : undefined;
              return (
                <li
                  className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm"
                  key={task.id}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">{task.title}</h3>
                      <p className="mt-1 text-sm text-zinc-600">
                        {taskStatusLabels[task.status]} ·{" "}
                        {workPriorityLabels[task.priority]}
                        {task.client_visible ? " · Client-visible" : ""}
                      </p>
                    </div>
                    <p className="text-sm text-zinc-600">
                      {assignee
                        ? `Assigned to ${assignee.fullName ?? assignee.jobTitle ?? "staff member"}`
                        : task.assignee_id
                          ? "Assigned staff member"
                          : "Unassigned"}
                    </p>
                  </div>
                  {task.description && (
                    <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-700">
                      {task.description}
                    </p>
                  )}
                  <div className="grid gap-4 md:grid-cols-2">
                    <section className="space-y-3">
                      <h4 className="text-sm font-semibold">Checklist</h4>
                      {checklistsResult.data
                        .filter((item) => item.task_id === task.id)
                        .map((item) => (
                          <TaskChecklistToggleForm
                            completed={item.completed}
                            itemId={item.id}
                            key={item.id}
                            projectId={project.id}
                            title={item.title}
                          />
                        ))}
                      {canManageProject ? (
                        <TaskChecklistForm
                          projectId={project.id}
                          taskId={task.id}
                        />
                      ) : null}
                    </section>
                    {canManageProject ? (
                      <section className="space-y-3">
                        <h4 className="text-sm font-semibold">Dependencies</h4>
                        <TaskDependencyForm
                          projectId={project.id}
                          taskId={task.id}
                          tasks={tasksResult.data.map((item) => ({
                            id: item.id,
                            title: item.title,
                          }))}
                        />
                      </section>
                    ) : null}
                  </div>
                  <section className="space-y-3">
                    <h4 className="text-sm font-semibold">Comments</h4>
                    {commentsResult.data
                      .filter((comment) => comment.task_id === task.id)
                      .map((comment) => (
                        <p className="rounded-lg bg-zinc-50 p-3 text-sm" key={comment.id}>
                          {comment.body}
                          {comment.client_visible ? " · Client-visible" : ""}
                        </p>
                      ))}
                    {canManageProject ? (
                      <TaskCommentForm projectId={project.id} taskId={task.id} />
                    ) : null}
                  </section>
                  {canManageProject ? (
                    <TaskForm
                      members={activeMembers}
                      projectId={project.id}
                      task={{
                        id: task.id,
                        title: task.title,
                        description: task.description,
                        status: task.status,
                        priority: task.priority,
                        assigneeId: task.assignee_id,
                        dueDate: task.due_date,
                        clientVisible: task.client_visible,
                        recurrenceRule: task.recurrence_rule,
                        recurrenceEndDate: task.recurrence_end_date,
                      }}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
