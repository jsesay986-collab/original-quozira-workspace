import { io } from "next/cache";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/guards";
import {
  canManageCrm,
  crmBillingCycleLabels,
  crmContractStatusLabels,
} from "@/lib/crm/crm";
import { isCrmEnabled } from "@/lib/crm/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import {
  CreateContractForm,
  UpdateContractStatusForm,
  type CrmOption,
} from "../crm-forms";

export const instant = false;

export const metadata = {
  title: "Contracts | Quozira Workspace",
};

export default async function CrmContractsPage() {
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

  const [contractsResult, clientsResult, leadsResult, opportunitiesResult] =
    await Promise.all([
      supabase
        .from("crm_contracts")
        .select(
          "id, contract_number, title, client_id, lead_id, opportunity_id, version, status, start_date, end_date, contract_value, currency, billing_cycle, renewal_date, signed_at"
        )
        .order("created_at", { ascending: false }),
      supabase.from("clients").select("id, company_name").order("company_name"),
      supabase.from("crm_leads").select("id, company_name").order("company_name"),
      supabase.from("crm_opportunities").select("id, name").order("name"),
    ]);

  if (contractsResult.error) throw contractsResult.error;
  if (clientsResult.error) throw clientsResult.error;
  if (leadsResult.error) throw leadsResult.error;
  if (opportunitiesResult.error) throw opportunitiesResult.error;

  const clientNames = new Map(
    (clientsResult.data ?? []).map((client) => [client.id, client.company_name])
  );
  const leadNames = new Map(
    (leadsResult.data ?? []).map((lead) => [lead.id, lead.company_name])
  );
  const opportunityNames = new Map(
    (opportunitiesResult.data ?? []).map((opp) => [opp.id, opp.name])
  );

  const clientOptions: CrmOption[] = (clientsResult.data ?? []).map((client) => ({
    id: client.id,
    label: client.company_name,
  }));
  const leadOptions: CrmOption[] = (leadsResult.data ?? []).map((lead) => ({
    id: lead.id,
    label: lead.company_name,
  }));
  const opportunityOptions: CrmOption[] = (opportunitiesResult.data ?? []).map(
    (opp) => ({ id: opp.id, label: opp.name })
  );

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Sales"
        title="Contracts"
        description="Client agreements with version, signature and renewal tracking. Contract numbers are assigned automatically."
      />

      {canManage && (
        <Card>
          <h2 className="text-lg font-semibold text-zinc-950">New contract</h2>
          <div className="mt-4">
            <CreateContractForm
              clients={clientOptions}
              leads={leadOptions}
              opportunities={opportunityOptions}
            />
          </div>
        </Card>
      )}

      {contractsResult.data.length === 0 ? (
        <EmptyState
          title="No contracts yet"
          description="Create the first contract to start tracking agreements."
        />
      ) : (
        <ul className="space-y-4">
          {contractsResult.data.map((contract) => (
            <li
              className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6"
              key={contract.id}
            >
              <header className="space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                      {contract.contract_number} · v{contract.version}
                    </p>
                    <h2 className="mt-1 text-lg font-semibold text-zinc-950">
                      {contract.title}
                    </h2>
                    <p className="mt-1 text-sm text-zinc-600">
                      {clientNames.get(contract.client_id) ?? "Restricted client"}
                      {contract.lead_id
                        ? ` · Lead: ${leadNames.get(contract.lead_id) ?? "Restricted"}`
                        : ""}
                      {contract.opportunity_id
                        ? ` · Deal: ${opportunityNames.get(contract.opportunity_id) ?? "Restricted"}`
                        : ""}
                    </p>
                  </div>
                  <StatusBadge status={crmContractStatusLabels[contract.status]} />
                </div>
                <p className="text-sm text-zinc-600">
                  {contract.contract_value != null
                    ? `${contract.currency} ${Number(contract.contract_value).toLocaleString()}`
                    : "No value set"}
                  {contract.billing_cycle
                    ? ` · ${crmBillingCycleLabels[contract.billing_cycle]} billing`
                    : ""}
                  {contract.start_date ? ` · starts ${contract.start_date}` : ""}
                  {contract.end_date ? ` · ends ${contract.end_date}` : ""}
                  {contract.renewal_date ? ` · renews ${contract.renewal_date}` : ""}
                  {contract.signed_at
                    ? ` · signed ${new Date(contract.signed_at).toLocaleDateString()}`
                    : ""}
                </p>
              </header>
              {canManage && <UpdateContractStatusForm contract={contract} />}
            </li>
          ))}
        </ul>
      )}

      {!canManage && contractsResult.data.length > 0 && (
        <EmptyState
          title="Read-only access"
          description="Managers and administrators update contract statuses."
        />
      )}
    </div>
  );
}
