import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireRole } from "@/lib/auth/guards";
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
      "id, client_id, name, description, status, manager_id, start_date, due_date, client_visible, progress_percent"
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

  const [tasksResult, companyResult, staffResult, membersResult] =
    await Promise.all([
      supabase
        .from("tasks")
        .select(
          "id, project_id, title, description, status, priority, assignee_id, due_date, client_visible"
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
    ]);

  if (tasksResult.error) throw tasksResult.error;
  if (companyResult.error) throw companyResult.error;
  if (staffResult.error) throw staffResult.error;
  if (membersResult.error) throw membersResult.error;
  if (!companyResult.data) notFound();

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
              }}
              staff={staff}
            />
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
