import { io } from "next/cache";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/guards";
import { canManageCrm, crmOpportunityStageLabels } from "@/lib/crm/crm";
import { isCrmEnabled } from "@/lib/crm/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import {
  CreateOpportunityForm,
  UpdateOpportunityForm,
  type CrmOption,
} from "../crm-forms";

export const instant = false;

export const metadata = {
  title: "Opportunities | Quozira Workspace",
};

export default async function CrmOpportunitiesPage() {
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

  const [opportunitiesResult, leadsResult, clientsResult, staffResult] =
    await Promise.all([
      supabase
        .from("crm_opportunities")
        .select(
          "id, name, lead_id, client_id, stage, expected_value, currency, probability, expected_close_date, assigned_to, next_action, follow_up_date, lost_reason"
        )
        .order("created_at", { ascending: false }),
      supabase.from("crm_leads").select("id, company_name").order("company_name"),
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

  if (opportunitiesResult.error) throw opportunitiesResult.error;
  if (leadsResult.error) throw leadsResult.error;
  if (clientsResult.error) throw clientsResult.error;
  if (staffResult.error) throw staffResult.error;

  const leadNames = new Map(
    (leadsResult.data ?? []).map((lead) => [lead.id, lead.company_name])
  );
  const clientNames = new Map(
    (clientsResult.data ?? []).map((client) => [client.id, client.company_name])
  );
  const staffOptions: CrmOption[] = (staffResult.data ?? []).map((person) => ({
    id: person.id,
    label: person.full_name?.trim() || person.email,
  }));
  const staffNames = new Map(staffOptions.map((option) => [option.id, option.label]));

  const openValue = (opportunitiesResult.data ?? [])
    .filter((opp) => opp.stage !== "won" && opp.stage !== "lost")
    .reduce((total, opp) => total + Number(opp.expected_value ?? 0), 0);

  const leadOptions: CrmOption[] = (leadsResult.data ?? []).map((lead) => ({
    id: lead.id,
    label: lead.company_name,
  }));
  const clientOptions: CrmOption[] = (clientsResult.data ?? []).map((client) => ({
    id: client.id,
    label: client.company_name,
  }));

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Sales"
        title="Opportunities"
        description={`Sales pipeline with ${opportunitiesResult.data.length} records and ${openValue.toLocaleString(undefined, { maximumFractionDigits: 2 })} in open expected value.`}
      />

      {canManage && (
        <Card>
          <h2 className="text-lg font-semibold text-zinc-950">New opportunity</h2>
          <div className="mt-4">
            <CreateOpportunityForm
              clients={clientOptions}
              leads={leadOptions}
              staffOptions={staffOptions}
            />
          </div>
        </Card>
      )}

      {opportunitiesResult.data.length === 0 ? (
        <EmptyState
          title="No opportunities yet"
          description="Create the first deal to start tracking the sales pipeline."
        />
      ) : (
        <ul className="space-y-4">
          {opportunitiesResult.data.map((opportunity) => (
            <li
              className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6"
              key={opportunity.id}
            >
              <header className="space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-zinc-950">
                      {opportunity.name}
                    </h2>
                    <p className="mt-1 text-sm text-zinc-600">
                      {opportunity.lead_id
                        ? `Lead: ${leadNames.get(opportunity.lead_id) ?? "Restricted"}`
                        : ""}
                      {opportunity.lead_id && opportunity.client_id ? " · " : ""}
                      {opportunity.client_id
                        ? `Client: ${clientNames.get(opportunity.client_id) ?? "Restricted"}`
                        : ""}
                      {!opportunity.lead_id && !opportunity.client_id
                        ? "No linked lead or client"
                        : ""}
                    </p>
                  </div>
                  <StatusBadge
                    status={crmOpportunityStageLabels[opportunity.stage]}
                  />
                </div>
                <p className="text-sm text-zinc-600">
                  {opportunity.expected_value != null
                    ? `${opportunity.currency} ${Number(opportunity.expected_value).toLocaleString()}`
                    : "No value set"}
                  {opportunity.probability != null
                    ? ` · ${opportunity.probability}% probability`
                    : ""}
                  {opportunity.expected_close_date
                    ? ` · closes ${opportunity.expected_close_date}`
                    : ""}
                  {opportunity.follow_up_date
                    ? ` · follow up ${opportunity.follow_up_date}`
                    : ""}
                  {opportunity.assigned_to
                    ? ` · ${staffNames.get(opportunity.assigned_to) ?? "Assigned"}`
                    : ""}
                </p>
                {opportunity.next_action && (
                  <p className="text-sm text-zinc-700">
                    Next action: {opportunity.next_action}
                  </p>
                )}
                {opportunity.lost_reason && (
                  <p className="text-sm text-red-700">
                    Lost reason: {opportunity.lost_reason}
                  </p>
                )}
              </header>
              {canManage && (
                <UpdateOpportunityForm
                  opportunity={{
                    id: opportunity.id,
                    stage: opportunity.stage,
                    lostReason: opportunity.lost_reason,
                    nextAction: opportunity.next_action,
                    followUpDate: opportunity.follow_up_date,
                    probability: opportunity.probability,
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      {!canManage && opportunitiesResult.data.length > 0 && (
        <EmptyState
          title="Read-only access"
          description="Managers and administrators update opportunity stages and details."
        />
      )}
    </div>
  );
}
