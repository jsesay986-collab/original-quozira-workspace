import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/guards";
import { canManageCrm } from "@/lib/crm/crm";
import { isCrmEnabled } from "@/lib/crm/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { CreateLeadForm, type CrmOption } from "../crm-forms";

export const instant = false;

export const metadata = {
  title: "Leads | Quozira Workspace",
};

export default async function CrmLeadsPage() {
  await io();
  if (!isCrmEnabled()) notFound();

  const profile = await requireRole([
    "super_admin",
    "admin",
    "manager",
    "employee",
  ]);
  const canManage = canManageCrm(profile.role);
  const supabase = await createSupabaseServerClient();

  const [leadsResult, clientsResult, staffResult] = await Promise.all([
    supabase
      .from("crm_leads")
      .select(
        "id, company_name, contact_name, email, source, status, estimated_value_usd, assigned_to, converted_client_id, created_at"
      )
      .order("created_at", { ascending: false }),
    supabase.from("clients").select("id, company_name"),
    profile.role === "super_admin" || profile.role === "admin"
      ? supabase
          .from("profiles")
          .select("id, full_name, email")
          .in("role", ["super_admin", "admin", "manager", "employee"])
          .eq("status", "active")
          .order("full_name")
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (leadsResult.error) throw leadsResult.error;
  if (clientsResult.error) throw clientsResult.error;
  if (staffResult.error) throw staffResult.error;

  const clientNames = new Map(
    (clientsResult.data ?? []).map((client) => [client.id, client.company_name])
  );
  const staffNames = new Map(
    (staffResult.data ?? []).map((person) => [
      person.id,
      person.full_name?.trim() || person.email,
    ])
  );

  const staffOptions: CrmOption[] = (staffResult.data ?? []).map((person) => ({
    id: person.id,
    label: person.full_name?.trim() || person.email,
  }));

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Sales"
        title="Leads"
        description="Prospective companies before they become clients. Won leads must be linked to the client record they converted into."
      />

      {canManage && (
        <Card>
          <h2 className="text-lg font-semibold text-zinc-950">New lead</h2>
          <div className="mt-4">
            <CreateLeadForm staffOptions={staffOptions} />
          </div>
        </Card>
      )}

      {leadsResult.data.length === 0 ? (
        <EmptyState
          title="No leads yet"
          description="Create the first lead to start the sales pipeline."
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 text-xs uppercase tracking-wide text-zinc-500">
              <tr>
                <th className="px-4 py-3">Company</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Est. value</th>
                <th className="px-4 py-3">Assigned</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {leadsResult.data.map((lead) => (
                <tr className="border-b border-zinc-100 last:border-0" key={lead.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-zinc-950">{lead.company_name}</p>
                    {lead.converted_client_id && (
                      <p className="text-xs text-zinc-500">
                        Client:{" "}
                        {clientNames.get(lead.converted_client_id) ?? "Restricted"}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {lead.contact_name ?? "—"}
                    {lead.email && (
                      <p className="text-xs text-zinc-500">{lead.email}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 capitalize">{lead.source}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={lead.status.replace("_", " ")} />
                  </td>
                  <td className="px-4 py-3">
                    {lead.estimated_value_usd != null
                      ? `$${Number(lead.estimated_value_usd).toLocaleString()}`
                      : "—"}
                  </td>
                  <td className="px-4 py-3">
                    {lead.assigned_to
                      ? (staffNames.get(lead.assigned_to) ?? "Assigned")
                      : "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      className="text-sm font-medium text-zinc-800 underline underline-offset-4 hover:text-zinc-950"
                      href={`/admin/crm/leads/${lead.id}`}
                    >
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
