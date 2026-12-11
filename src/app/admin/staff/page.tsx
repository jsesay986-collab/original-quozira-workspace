import Link from "next/link";
import { io } from "next/cache";
import { requireAdminProfile } from "@/lib/auth/guards";
import { areProfileFeaturesEnabled } from "@/lib/profiles/availability";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ProfileAvatar } from "@/components/profile-avatar";
import { Card, PageHeader, StatusBadge } from "@/components/ui";
import {
  ProfilePhotoCleanupForm,
  StaffInviteForm,
} from "./staff-forms";

export const metadata = {
  title: "Staff | Quozira Workspace",
};

export const instant = false;

const staffRoles = ["super_admin", "admin", "manager", "employee", "accountant"] as const;

export default async function StaffPage() {
  await io();
  const actor = await requireAdminProfile();
  if (!areProfileFeaturesEnabled()) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Administration"
          title="Staff profiles"
          description="Staff invitations, profile visibility and photo management require the reviewed profile migrations."
        />
        <Card>
          <p className="text-sm leading-6 text-slate-700">
            Profile features are safely disabled until the migrations have been reviewed, tested and applied to this environment.
          </p>
        </Card>
      </div>
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: staff, error: staffError } = await supabase
    .from("profiles")
    .select("id,email,full_name,role,status,job_title,avatar_path")
    .in("role", [...staffRoles])
    .order("full_name", { ascending: true });
  if (staffError) throw staffError;

  let clients: { id: string; company_name: string }[] = [];
  let pendingPhotoCount = 0;
  if (actor.role === "super_admin") {
    const [{ data: clientRows, error: clientsError }, { count, error: cleanupError }] =
      await Promise.all([
        supabase
          .from("clients")
          .select("id,company_name")
          .order("company_name", { ascending: true }),
        createSupabaseAdminClient()
          .from("profile_photo_cleanup")
          .select("id", { count: "exact", head: true })
          .is("cleaned_at", null),
      ]);
    if (clientsError) throw clientsError;
    if (cleanupError) throw cleanupError;
    clients = clientRows;
    pendingPhotoCount = count ?? 0;
  }

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const [timeResult, taskResult, ticketResult] = await Promise.all([
    supabase
      .from("time_entries")
      .select("employee_id,hours")
      .gte("work_date", monthStart.toISOString().slice(0, 10)),
    supabase
      .from("tasks")
      .select("id,assignee_id,status")
      .neq("status", "done"),
    supabase
      .from("tickets")
      .select("id,assigned_to,status")
      .in("status", ["open", "in_progress", "waiting_on_client"]),
  ]);
  if (timeResult.error) throw timeResult.error;
  if (taskResult.error) throw taskResult.error;
  if (ticketResult.error) throw ticketResult.error;

  const hoursByStaff = new Map<string, number>();
  for (const entry of timeResult.data) {
    hoursByStaff.set(
      entry.employee_id,
      (hoursByStaff.get(entry.employee_id) ?? 0) + Number(entry.hours)
    );
  }
  const openTasksByStaff = new Map<string, number>();
  for (const task of taskResult.data) {
    if (!task.assignee_id) continue;
    openTasksByStaff.set(
      task.assignee_id,
      (openTasksByStaff.get(task.assignee_id) ?? 0) + 1
    );
  }
  const openTicketsByStaff = new Map<string, number>();
  for (const ticket of ticketResult.data) {
    if (!ticket.assigned_to) continue;
    openTicketsByStaff.set(
      ticket.assigned_to,
      (openTicketsByStaff.get(ticket.assigned_to) ?? 0) + 1
    );
  }

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Administration"
        title="Staff profiles"
        description="Roles control access. Positions are display labels only and never grant permissions."
      />

      {actor.role === "super_admin" && (
        <Card className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Invite staff</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              Invitations require Super Administrator MFA verification. Only managers and employees can be assigned to client companies.
            </p>
          </div>
          <StaffInviteForm clients={clients} />
        </Card>
      )}

      {actor.role === "super_admin" && (
        <Card className="space-y-3">
          <h2 className="text-lg font-semibold">Private photo cleanup</h2>
          <p className="text-sm leading-6 text-slate-600">
            Replaced objects are recorded until private Storage confirms deletion. Retry this queue after a temporary Storage error.
          </p>
          <ProfilePhotoCleanupForm pendingCount={pendingPhotoCount} />
        </Card>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Workspace staff</h2>
        {staff.length === 0 ? (
          <Card>
            <p className="text-sm text-slate-600">No staff profiles are available.</p>
          </Card>
        ) : (
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {staff.map((member) => (
              <li key={member.id}>
                <Link
                  className="flex min-h-20 items-center gap-4 p-4 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--brand-blue)]"
                  href={`/admin/staff/${member.id}`}
                >
                  <ProfileAvatar
                    avatarPath={member.avatar_path}
                    name={member.full_name}
                    profileId={member.id}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-slate-950">
                      {member.full_name || member.email}
                    </span>
                    <span className="mt-1 block truncate text-sm text-slate-600">
                      {member.job_title || member.role.replaceAll("_", " ")}
                    </span>
                    <span className="mt-1 block truncate text-xs text-slate-500">
                      {member.email}
                    </span>
                  </span>
                  <StatusBadge status={member.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Staff activity this month</h2>
        <p className="text-sm text-slate-600">
          Hours logged, open assigned tasks and open assigned tickets visible to your account.
        </p>
        {staff.length === 0 ? (
          <Card>
            <p className="text-sm text-slate-600">No staff activity is available.</p>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {staff.map((member) => (
              <Card className="p-5" key={member.id}>
                <h3 className="font-semibold text-slate-950">
                  {member.full_name || member.email}
                </h3>
                <p className="mt-1 text-xs capitalize text-slate-500">
                  {member.role.replaceAll("_", " ")}
                </p>
                <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-lg bg-slate-50 px-2 py-3">
                    <dt className="text-xs text-slate-500">Hours</dt>
                    <dd className="mt-1 font-semibold">
                      {(hoursByStaff.get(member.id) ?? 0).toLocaleString(undefined, {
                        maximumFractionDigits: 2,
                      })}
                    </dd>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-2 py-3">
                    <dt className="text-xs text-slate-500">Tasks</dt>
                    <dd className="mt-1 font-semibold">
                      {openTasksByStaff.get(member.id) ?? 0}
                    </dd>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-2 py-3">
                    <dt className="text-xs text-slate-500">Tickets</dt>
                    <dd className="mt-1 font-semibold">
                      {openTicketsByStaff.get(member.id) ?? 0}
                    </dd>
                  </div>
                </dl>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
