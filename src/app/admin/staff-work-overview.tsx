import Link from "next/link";
import { Card } from "@/components/ui";
import {
  projectStatusLabels,
  taskStatusLabels,
  workPriorityLabels,
} from "@/lib/admin/projects";
import { LocalDateTime } from "@/components/local-date-time";
import { isOfficeAdminEnabled } from "@/lib/office/availability";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import { isStaffWorkTrackingEnabled } from "@/lib/staff-work-tracking/availability";
import type { AppRole } from "@/lib/supabase/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { WorkTrackingControls } from "./work-tracking-controls";

export async function StaffWorkOverview({
  profileId,
  role,
}: {
  profileId: string;
  role: AppRole;
}) {
  if (!isPhase4Enabled()) {
    return (
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Your work</h2>
        <Card className="border-dashed bg-slate-50 p-5">
          <p className="text-sm leading-6 text-zinc-600">
            Projects, tasks and time summaries are unavailable because Phase 4
            is disabled in this environment.
          </p>
        </Card>
      </section>
    );
  }

  const supabase = await createSupabaseServerClient();
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  const monthStartValue = monthStart.toISOString().slice(0, 10);
  const nextMonthStart = new Date(
    Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 1)
  )
    .toISOString()
    .slice(0, 10);
  const isAdministrator = role === "super_admin" || role === "admin";
  const canTrackBillable = role === "manager" || role === "employee";
  const trackingEnabled = isStaffWorkTrackingEnabled();

  const [projectsResult, membersResult, tasksResult, entriesResult, meetingsResult] =
    await Promise.all([
      supabase
        .from("projects")
        .select("id, name, status, due_date, manager_id")
        .in("status", ["planned", "active", "on_hold"])
        .order("due_date", { ascending: true })
        .limit(40),
      supabase
        .from("project_members")
        .select("project_id")
        .eq("user_id", profileId)
        .is("ended_at", null),
      supabase
        .from("tasks")
        .select("id, project_id, title, status, priority, due_date, assignee_id")
        .neq("status", "done")
        .order("due_date", { ascending: true })
        .limit(isAdministrator ? 8 : 20),
      supabase
        .from("time_entries")
        .select("hours")
        .eq("employee_id", profileId)
        .gte("work_date", monthStartValue)
        .lt("work_date", nextMonthStart),
      isOfficeAdminEnabled()
        ? supabase
            .from("office_meetings")
            .select("id, title, starts_at, location")
            .eq("status", "scheduled")
            .gte("starts_at", new Date().toISOString())
            .order("starts_at")
            .limit(4)
        : Promise.resolve({ data: [], error: null }),
    ]);

  if (projectsResult.error) throw projectsResult.error;
  if (membersResult.error) throw membersResult.error;
  if (tasksResult.error) throw tasksResult.error;
  if (entriesResult.error) throw entriesResult.error;
  if (meetingsResult.error) throw meetingsResult.error;

  const memberProjectIds = new Set(
    membersResult.data.map((membership) => membership.project_id)
  );
  const projects = isAdministrator
    ? projectsResult.data.slice(0, 8)
    : projectsResult.data
        .filter(
          (project) =>
            project.manager_id === profileId ||
            memberProjectIds.has(project.id)
        )
        .slice(0, 8);
  const tasks = tasksResult.data;
  const projectNames = new Map(
    projectsResult.data.map((project) => [project.id, project.name])
  );
  const recordedHours = entriesResult.data.reduce(
    (total, entry) => total + Number(entry.hours),
    0
  );

  let attendance: { id: string; clockedInAt: string } | null = null;
  let timer: {
    id: string;
    startedAt: string;
    serviceLabel: string;
    projectName: string | null;
    taskTitle: string | null;
    description: string;
  } | null = null;
  let serviceOptions: { id: string; label: string }[] = [];
  let projectOptions: { id: string; label: string }[] = [];
  let taskOptions: { id: string; label: string }[] = [];
  let onlineStaff: { id: string; name: string; role: AppRole }[] = [];

  if (trackingEnabled) {
    const [attendanceResult, timerResult] = await Promise.all([
      supabase
        .from("staff_attendance_sessions")
        .select("id, clocked_in_at")
        .eq("employee_id", profileId)
        .is("clocked_out_at", null)
        .maybeSingle(),
      canTrackBillable
        ? supabase
            .from("staff_work_timers")
            .select(
              "id, subscription_id, client_id, project_id, task_id, description, started_at"
            )
            .eq("employee_id", profileId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (attendanceResult.error) throw attendanceResult.error;
    if (timerResult.error) throw timerResult.error;
    if (attendanceResult.data) {
      attendance = {
        id: attendanceResult.data.id,
        clockedInAt: attendanceResult.data.clocked_in_at,
      };
    }

    if (canTrackBillable) {
      const today = new Date().toISOString().slice(0, 10);
      const subscriptionsResult = await supabase
        .from("client_subscriptions")
        .select(
          "id, client_id, service_id, hours_per_month, billing_cycle, assigned_agent_id, start_date, end_date, status"
        )
        .eq("status", "active")
        .lte("start_date", today);
      if (subscriptionsResult.error) throw subscriptionsResult.error;
      const availableSubscriptions = subscriptionsResult.data.filter(
        (subscription) =>
          (subscription.end_date === null || subscription.end_date >= today) &&
          (subscription.assigned_agent_id === null ||
            subscription.assigned_agent_id === profileId)
      );
      const clientIds = [
        ...new Set(availableSubscriptions.map((subscription) => subscription.client_id)),
      ];
      const serviceIds = [
        ...new Set(availableSubscriptions.map((subscription) => subscription.service_id)),
      ];
      const [clientsResult, servicesResult] = await Promise.all([
        clientIds.length > 0
          ? supabase
              .from("clients")
              .select("id, company_name")
              .in("id", clientIds)
          : Promise.resolve({ data: [], error: null }),
        serviceIds.length > 0
          ? supabase.from("services").select("id, name").in("id", serviceIds)
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (clientsResult.error) throw clientsResult.error;
      if (servicesResult.error) throw servicesResult.error;
      const clientNames = new Map(
        clientsResult.data.map((client) => [client.id, client.company_name])
      );
      const serviceNames = new Map(
        servicesResult.data.map((service) => [service.id, service.name])
      );
      const subscriptionLabels = new Map<string, string>();

      serviceOptions = availableSubscriptions.map((subscription) => {
        const label = [
          clientNames.get(subscription.client_id) ?? "Client",
          serviceNames.get(subscription.service_id) ?? "Service",
          subscription.billing_cycle === "one_time"
            ? `${subscription.hours_per_month} one-time hours`
            : `${subscription.hours_per_month} hours/month`,
        ].join(" · ");
        subscriptionLabels.set(subscription.id, label);
        return { id: subscription.id, label };
      });

      const assignedProjects = projectsResult.data.filter(
        (project) =>
          project.manager_id === profileId ||
          memberProjectIds.has(project.id)
      );
      projectOptions = assignedProjects.map((project) => ({
        id: project.id,
        label: project.name,
      }));
      taskOptions = tasks
        .filter(
          (task) =>
            task.assignee_id === profileId ||
            (role === "manager" &&
              assignedProjects.some((project) => project.id === task.project_id))
        )
        .map((task) => ({
          id: task.id,
          label: `${task.title} · ${projectNames.get(task.project_id) ?? "Project"}`,
        }));

      if (timerResult.data) {
        timer = {
          id: timerResult.data.id,
          startedAt: timerResult.data.started_at,
          serviceLabel:
            subscriptionLabels.get(timerResult.data.subscription_id) ??
            "Active client service",
          projectName: timerResult.data.project_id
            ? projectNames.get(timerResult.data.project_id) ?? null
            : null,
          taskTitle:
            tasks.find((task) => task.id === timerResult.data?.task_id)?.title ??
            null,
          description: timerResult.data.description,
        };
      }
    }

    if (isAdministrator) {
      const onlineResult = await supabase
        .from("staff_attendance_sessions")
        .select("employee_id")
        .is("clocked_out_at", null);
      if (onlineResult.error) throw onlineResult.error;
      const onlineIds = [...new Set(onlineResult.data.map((row) => row.employee_id))];
      if (onlineIds.length > 0) {
        const profilesResult = await supabase
          .from("profiles")
          .select("id, full_name, role")
          .in("id", onlineIds);
        if (profilesResult.error) throw profilesResult.error;
        onlineStaff = profilesResult.data.map((staff) => ({
          id: staff.id,
          name: staff.full_name ?? "Staff member",
          role: staff.role,
        }));
      }
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold">
          {isAdministrator ? "Workspace activity" : "Your work"}
        </h2>
        <p className="mt-1 text-sm leading-6 text-zinc-600">
          Projects, open tasks and recorded hours are loaded from your assigned
          Workspace records.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard label={isAdministrator ? "Active projects" : "Assigned projects"} value={projects.length} />
        <MetricCard label="Open tasks" value={tasks.length} />
        <MetricCard
          label="Hours recorded this month"
          value={recordedHours.toLocaleString(undefined, {
            maximumFractionDigits: 2,
          })}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3">
          <h3 className="font-semibold">
            {isAdministrator ? "Active projects" : "Assigned projects"}
          </h3>
          {projects.length === 0 ? (
            <p className="text-sm text-zinc-600">
              No active projects are assigned to your workspace yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {projects.map((project) => (
                <li key={project.id}>
                  <Link
                    className="font-medium text-blue-800 hover:underline"
                    href={`/admin/projects/${project.id}`}
                  >
                    {project.name}
                  </Link>
                  <span className="ml-2 text-sm text-zinc-600">
                    {projectStatusLabels[project.status]}
                    {project.due_date ? ` · Due ${project.due_date}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="space-y-3">
          <h3 className="font-semibold">Open tasks</h3>
          {tasks.length === 0 ? (
            <p className="text-sm text-zinc-600">
              There are no open tasks visible to your account.
            </p>
          ) : (
            <ul className="space-y-3">
              {tasks.map((task) => (
                <li className="border-b border-zinc-100 pb-3 last:border-0" key={task.id}>
                  <Link
                    className="font-medium text-blue-800 hover:underline"
                    href={`/admin/projects/${task.project_id}`}
                  >
                    {task.title}
                  </Link>
                  <p className="mt-1 text-xs text-zinc-600">
                    {projectNames.get(task.project_id) ?? "Project"} ·{" "}
                    {taskStatusLabels[task.status]} ·{" "}
                    {workPriorityLabels[task.priority]}
                    {task.due_date ? ` · Due ${task.due_date}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {isOfficeAdminEnabled() && (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold">Upcoming meetings</h3>
            <Link
              className="text-sm font-medium text-blue-800 hover:underline"
              href="/admin/office"
            >
              Open office
            </Link>
          </div>
          {meetingsResult.data.length === 0 ? (
            <p className="text-sm text-zinc-600">
              No upcoming meetings are scheduled.
            </p>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {meetingsResult.data.map((meeting) => (
                <li
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  key={meeting.id}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{meeting.title}</p>
                    {meeting.location && (
                      <p className="mt-1 truncate text-xs text-zinc-600">
                        {meeting.location}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 text-xs text-zinc-600">
                    <LocalDateTime value={meeting.starts_at} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {trackingEnabled ? (
        <>
          <WorkTrackingControls
            attendance={attendance}
            canTrackBillable={canTrackBillable}
            projects={projectOptions}
            subscriptions={serviceOptions}
            tasks={taskOptions}
            timer={timer}
          />
          {isAdministrator && (
            <Card className="space-y-3">
              <h3 className="font-semibold">
                Online staff ({onlineStaff.length})
              </h3>
              {onlineStaff.length === 0 ? (
                <p className="text-sm text-zinc-600">
                  No staff members are currently online.
                </p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {onlineStaff.map((staff) => (
                    <li
                      className="rounded-full bg-emerald-50 px-3 py-1 text-sm text-emerald-900"
                      key={staff.id}
                    >
                      {staff.name} · {staff.role.replace("_", " ")}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </>
      ) : (
        <Card className="border-dashed bg-slate-50 p-5">
          <h3 className="font-semibold">Attendance and billable timers</h3>
          <p className="mt-1 text-sm leading-6 text-zinc-600">
            This workflow is waiting for its database migration and the
            STAFF_WORK_TRACKING_ENABLED feature flag.
          </p>
        </Card>
      )}
    </section>
  );
}

function MetricCard({ label, value }: { label: string; value: number | string }) {
  return (
    <Card>
      <p className="text-sm font-medium text-zinc-600">{label}</p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
    </Card>
  );
}
