import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/guards";
import { canManageCrm, crmActivityTypeLabels } from "@/lib/crm/crm";
import { isCrmEnabled } from "@/lib/crm/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { ActivityForm, UpdateLeadForm, type CrmOption } from "../../crm-forms";

export const instant = false;

export const metadata = {
  title: "Lead | Quozira Workspace",
};

export default async function CrmLeadDetailPage({
  params,
}: {
  params: Promise<{ leadId: string }>;
}) {
  await io();
  if (!isCrmEnabled()) notFound();

  const { leadId } = await params;
  const profile = await requireRole([
    "super_admin",
    "admin",
    "manager",
    "employee",
  ]);
  const canManage = canManageCrm(profile.role);
  const supabase = await createSupabaseServerClient();

  const [leadResult, activitiesResult, clientsResult, staffResult] =
    await Promise.all([
      supabase
        .from("crm_leads")
        .select(
          "id, company_name, contact_name, email, phone, website, country, source, status, estimated_value_usd, assigned_to, notes, converted_client_id, lost_reason, created_at"
        )
        .eq("id", leadId)
        .maybeSingle(),
      supabase
        .from("crm_activities")
        .select("id, activity_type, subject, body, occurred_at, created_by")
        .eq("lead_id", leadId)
        .order("occurred_at", { ascending: false }),
      supabase.from("clients").select("id, company_name").order("company_name"),
      profile.role === "super_admin" || profile.role === "admin"
        ? supabase
            .from("profiles")
            .select("id, full_name, email")
            .in("role", ["super_admin", "admin", "manager", "employee"])
            .eq("status", "active")
            .order("full_name")
        : Promise.resolve({ data: [], error: null }),
    ]);

  if (leadResult.error) throw leadResult.error;
  if (activitiesResult.error) throw activitiesResult.error;
  if (clientsResult.error) throw clientsResult.error;
  if (staffResult.error) throw staffResult.error;
  if (!leadResult.data) notFound();

  const lead = leadResult.data;
  const clientNames = new Map(
    (clientsResult.data ?? []).map((client) => [client.id, client.company_name])
  );
  const staffOptions: CrmOption[] = (staffResult.data ?? []).map((person) => ({
    id: person.id,
    label: person.full_name?.trim() || person.email,
  }));
  const staffNames = new Map(staffOptions.map((option) => [option.id, option.label]));

  const details: [string, string][] = [
    ["Contact", lead.contact_name ?? "—"],
    ["Email", lead.email ?? "—"],
    ["Phone", lead.phone ?? "—"],
    ["Website", lead.website ?? "—"],
    ["Country", lead.country ?? "—"],
    [
      "Estimated value",
      lead.estimated_value_usd != null
        ? `$${Number(lead.estimated_value_usd).toLocaleString()}`
        : "—",
    ],
    [
      "Assigned to",
      lead.assigned_to ? (staffNames.get(lead.assigned_to) ?? "Assigned") : "Unassigned",
    ],
    [
      "Converted client",
      lead.converted_client_id
        ? (clientNames.get(lead.converted_client_id) ?? "Restricted client")
        : "—",
    ],
    ["Lost reason", lead.lost_reason ?? "—"],
    ["Created", new Date(lead.created_at).toLocaleString()],
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Sales"
        title={lead.company_name}
        description="Lead details, pipeline status and communication history."
        actions={
          <Link
            className="inline-flex min-h-11 items-center rounded-lg border border-zinc-300 bg-white px-4 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
            href="/admin/crm/leads"
          >
            Back to leads
          </Link>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={lead.status.replace("_", " ")} />
            <span className="text-sm text-zinc-600 capitalize">
              Source: {lead.source.replace("_", " ")}
            </span>
          </div>
          <dl className="mt-6 grid gap-4 sm:grid-cols-2">
            {details.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                  {label}
                </dt>
                <dd className="mt-1 text-sm text-zinc-900">{value}</dd>
              </div>
            ))}
          </dl>
          {lead.notes && (
            <div className="mt-6 border-t border-zinc-100 pt-4">
              <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                Notes
              </p>
              <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-700">
                {lead.notes}
              </p>
            </div>
          )}
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-zinc-950">Activity</h2>
          {activitiesResult.data.length === 0 ? (
            <p className="mt-3 text-sm text-zinc-600">No activity logged yet.</p>
          ) : (
            <ul className="mt-4 space-y-4">
              {activitiesResult.data.map((activity) => (
                <li className="border-b border-zinc-100 pb-3 last:border-0 last:pb-0" key={activity.id}>
                  <p className="text-sm font-medium text-zinc-900">{activity.subject}</p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {crmActivityTypeLabels[activity.activity_type]} ·{" "}
                    {new Date(activity.occurred_at).toLocaleString()}
                    {activity.created_by
                      ? ` · ${staffNames.get(activity.created_by) ?? "Staff"}`
                      : ""}
                  </p>
                  {activity.body && (
                    <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-700">
                      {activity.body}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-6 border-t border-zinc-100 pt-4">
            <ActivityForm fixedLeadId={lead.id} leads={[]} opportunities={[]} clients={[]} />
          </div>
        </Card>
      </div>

      {canManage && (
        <Card>
          <h2 className="text-lg font-semibold text-zinc-950">Update lead</h2>
          <p className="mt-1 text-sm text-zinc-600">
            Move the lead through the pipeline. Marking it won requires the client
            company it converted into; marking it lost requires a reason.
          </p>
          <div className="mt-4">
            <UpdateLeadForm
              clients={(clientsResult.data ?? []).map((client) => ({
                id: client.id,
                label: client.company_name,
              }))}
              lead={{
                id: lead.id,
                status: lead.status,
                convertedClientId: lead.converted_client_id,
                lostReason: lead.lost_reason,
                assignedTo: lead.assigned_to,
                notes: lead.notes,
              }}
              staffOptions={staffOptions}
            />
          </div>
        </Card>
      )}

      {!canManage && (
        <EmptyState
          title="Read-only access"
          description="Managers and administrators update lead status, assignment and notes."
        />
      )}
    </div>
  );
}
