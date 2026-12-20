import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth/guards";
import { isConnectEnabled } from "@/lib/connect/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  AddWorkspaceAgentForm,
  RemoveWorkspaceAgentForm,
} from "./member-forms";

export const instant = false;

export const metadata = {
  title: "Teams & Access | QUOZIRA Connect",
};

export default async function ConnectTeamsPage() {
  if (!isConnectEnabled()) notFound();

  await requireRole(["super_admin", "admin"]);
  const supabase = await createSupabaseServerClient();
  const [
    { data: workspaces, error: workspacesError },
    { data: staff, error: staffError },
  ] = await Promise.all([
    supabase
      .from("connect_workspaces")
      .select("id, name, client_id, is_internal")
      .eq("active", true)
      .order("is_internal", { ascending: false })
      .order("name", { ascending: true }),
    supabase
      .from("profiles")
      .select("id, full_name, email")
      .eq("status", "active")
      .in("role", ["manager", "employee"])
      .order("full_name", { ascending: true }),
  ]);
  if (workspacesError) throw workspacesError;
  if (staffError) throw staffError;

  const workspaceIds = workspaces.map((workspace) => workspace.id);
  const { data: memberships, error: membershipsError } =
    workspaceIds.length > 0
      ? await supabase
          .from("connect_workspace_members")
          .select("id, workspace_id, profile_id, member_role")
          .in("workspace_id", workspaceIds)
          .eq("active", true)
          .order("created_at", { ascending: true })
      : { data: [], error: null };
  if (membershipsError) throw membershipsError;

  const staffById = new Map(
    staff.map((profile) => [
      profile.id,
      profile.full_name?.trim() || profile.email || "Staff member",
    ])
  );
  const membersByWorkspace = new Map<
    string,
    { id: string; profileId: string; role: string }[]
  >();
  for (const membership of memberships) {
    const members = membersByWorkspace.get(membership.workspace_id) ?? [];
    members.push({
      id: membership.id,
      profileId: membership.profile_id,
      role: membership.member_role,
    });
    membersByWorkspace.set(membership.workspace_id, members);
  }

  const staffOptions = staff.map((profile) => ({
    id: profile.id,
    name: profile.full_name?.trim() || profile.email || "Staff member",
  }));

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="QUOZIRA Connect"
        title="Teams & access"
        description="Assign active staff to one or more client workspaces. Agents only see conversations in workspaces where they are members; administrators can access every workspace."
        actions={
          <Link
            className="inline-flex min-h-11 items-center rounded-lg border border-[var(--brand-border)] px-4 text-sm font-semibold transition-colors hover:bg-[var(--brand-surface)]"
            href="/admin/connect/inbox"
          >
            Open live inbox
          </Link>
        }
      />

      {workspaces.length === 0 ? (
        <Card>
          <EmptyState
            title="No active Connect workspaces"
            description="Create or activate a client in Workspace first. Connect creates a workspace for each client automatically."
          />
        </Card>
      ) : (
        <section aria-label="Connect workspace teams" className="space-y-4">
          {workspaces.map((workspace) => {
            const members = membersByWorkspace.get(workspace.id) ?? [];
            return (
              <Card className="space-y-5" key={workspace.id}>
                <header className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand-muted)]">
                      {workspace.is_internal ? "Quozira website" : "Client workspace"}
                    </p>
                    <h2 className="mt-1 text-lg font-semibold">{workspace.name}</h2>
                  </div>
                  {workspace.is_internal && (
                    <Link
                      className="text-sm font-semibold text-[var(--brand-blue)] underline"
                      href="/admin/connect/widget"
                    >
                      Website widget settings
                    </Link>
                  )}
                </header>

                <div className="space-y-3">
                  <h3 className="text-sm font-semibold">Assigned team</h3>
                  {members.length === 0 ? (
                    <p className="text-sm text-[var(--brand-muted)]">
                      No agents are assigned yet.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[var(--brand-border)] rounded-lg border border-[var(--brand-border)]">
                      {members.map((member) => (
                        <li
                          className="flex flex-wrap items-center justify-between gap-3 px-3 py-3"
                          key={member.id}
                        >
                          <div>
                            <p className="text-sm font-medium">
                              {staffById.get(member.profileId) ??
                                "Inactive or unavailable staff"}
                            </p>
                            <p className="text-xs capitalize text-[var(--brand-muted)]">
                              {member.role}
                            </p>
                          </div>
                          <RemoveWorkspaceAgentForm
                            memberId={member.id}
                            workspaceId={workspace.id}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {staffOptions.length > 0 ? (
                  <AddWorkspaceAgentForm
                    staff={staffOptions}
                    workspaceId={workspace.id}
                  />
                ) : (
                  <p className="text-sm text-[var(--brand-muted)]">
                    Add an active manager or employee profile before assigning agents.
                  </p>
                )}
              </Card>
            );
          })}
        </section>
      )}
    </div>
  );
}
