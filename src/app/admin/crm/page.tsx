import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/guards";
import { isCrmEnabled } from "@/lib/crm/availability";
import { crmActivityTypeLabels } from "@/lib/crm/crm";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { ActivityForm } from "./crm-forms";

export const instant = false;

export const metadata = {
  title: "CRM | Quozira Workspace",
};

export default async function CrmOverviewPage() {
  await io();
  if (!isCrmEnabled()) notFound();

  const profile = await requireRole([
    "super_admin",
    "admin",
    "manager",
    "employee",
  ]);
  const supabase = await createSupabaseServerClient();

  const today = new Date().toISOString().slice(0, 10);
  const [
    leadsResult,
    openLeadsResult,
    opportunitiesResult,
    openOpportunitiesResult,
    followUpsResult,
    contractsResult,
    activeContractsResult,
    activitiesResult,
    clientsResult,
  ] = await Promise.all([
    supabase.from("crm_leads").select("id", { count: "exact", head: true }),
    supabase
      .from("crm_leads")
      .select("id", { count: "exact", head: true })
      .not("status", "in", '("won","lost")'),
    supabase.from("crm_opportunities").select("id", { count: "exact", head: true }),
    supabase
      .from("crm_opportunities")
      .select("id", { count: "exact", head: true })
      .not("stage", "in", '("won","lost")'),
    supabase
      .from("crm_opportunities")
      .select("id", { count: "exact", head: true })
      .not("stage", "in", '("won","lost")')
      .not("follow_up_date", "is", null)
      .lte("follow_up_date", today),
    supabase.from("crm_contracts").select("id", { count: "exact", head: true }),
    supabase
      .from("crm_contracts")
      .select("id", { count: "exact", head: true })
      .in("status", ["signed", "active", "expiring"]),
    supabase
      .from("crm_activities")
      .select("id, lead_id, opportunity_id, client_id, activity_type, subject, occurred_at")
      .order("occurred_at", { ascending: false })
      .limit(10),
    supabase.from("clients").select("id, company_name"),
  ]);

  for (const result of [
    leadsResult,
    openLeadsResult,
    opportunitiesResult,
    openOpportunitiesResult,
    followUpsResult,
    contractsResult,
    activeContractsResult,
    activitiesResult,
    clientsResult,
  ]) {
    if (result.error) throw result.error;
  }

  const activities = activitiesResult.data ?? [];
  const leadIds = [...new Set(activities.map((a) => a.lead_id).filter(Boolean))] as string[];
  const opportunityIds = [
    ...new Set(activities.map((a) => a.opportunity_id).filter(Boolean)),
  ] as string[];
  const [leadsResult2, opportunitiesResult2] = await Promise.all([
    leadIds.length
      ? supabase.from("crm_leads").select("id, company_name").in("id", leadIds)
      : Promise.resolve({ data: [], error: null }),
    opportunityIds.length
      ? supabase
          .from("crm_opportunities")
          .select("id, name")
          .in("id", opportunityIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (leadsResult2.error) throw leadsResult2.error;
  if (opportunitiesResult2.error) throw opportunitiesResult2.error;

  const leadNames = new Map(
    (leadsResult2.data ?? []).map((lead) => [lead.id, lead.company_name])
  );
  const opportunityNames = new Map(
    (opportunitiesResult2.data ?? []).map((opp) => [opp.id, opp.name])
  );
  const clientNames = new Map(
    (clientsResult.data ?? []).map((client) => [client.id, client.company_name])
  );

  const [allLeads, allOpportunities] = await Promise.all([
    supabase.from("crm_leads").select("id, company_name").order("company_name").limit(200),
    supabase.from("crm_opportunities").select("id, name").order("name").limit(200),
  ]);
  if (allLeads.error) throw allLeads.error;
  if (allOpportunities.error) throw allOpportunities.error;

  const activityTargets = {
    leads: (allLeads.data ?? []).map((lead) => ({
      id: lead.id,
      label: lead.company_name,
    })),
    opportunities: (allOpportunities.data ?? []).map((opp) => ({
      id: opp.id,
      label: opp.name,
    })),
    clients: (clientsResult.data ?? []).map((client) => ({
      id: client.id,
      label: client.company_name,
    })),
  };

  const stats = [
    { label: "Total leads", value: leadsResult.count ?? 0, href: "/admin/crm/leads" },
    { label: "Open leads", value: openLeadsResult.count ?? 0, href: "/admin/crm/leads" },
    { label: "Opportunities", value: opportunitiesResult.count ?? 0, href: "/admin/crm/opportunities" },
    { label: "Open pipeline", value: openOpportunitiesResult.count ?? 0, href: "/admin/crm/opportunities" },
    { label: "Follow-ups due", value: followUpsResult.count ?? 0, href: "/admin/crm/opportunities" },
    { label: "Active contracts", value: activeContractsResult.count ?? 0, href: "/admin/crm/contracts" },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Sales"
        title="CRM"
        description="Track leads, the sales pipeline, client communication and contracts in one place."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map((stat) => (
          <Link href={stat.href} key={stat.label}>
            <Card className="transition hover:border-zinc-400">
              <p className="text-sm text-zinc-600">{stat.label}</p>
              <p className="mt-2 text-3xl font-semibold text-zinc-950">{stat.value}</p>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-lg font-semibold text-zinc-950">Recent activity</h2>
          {activities.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-600">No CRM activity logged yet.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {activities.map((activity) => {
                const target = activity.lead_id
                  ? `Lead: ${leadNames.get(activity.lead_id) ?? "Restricted"}`
                  : activity.opportunity_id
                    ? `Deal: ${opportunityNames.get(activity.opportunity_id) ?? "Restricted"}`
                    : activity.client_id
                      ? `Client: ${clientNames.get(activity.client_id) ?? "Restricted"}`
                      : "Unlinked";
                return (
                  <li className="border-b border-zinc-100 pb-3 last:border-0 last:pb-0" key={activity.id}>
                    <p className="text-sm font-medium text-zinc-900">{activity.subject}</p>
                    <p className="mt-1 text-xs text-zinc-500">
                      {crmActivityTypeLabels[activity.activity_type]} · {target} ·{" "}
                      {new Date(activity.occurred_at).toLocaleString()}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-zinc-950">Log activity</h2>
          <p className="mt-1 text-sm text-zinc-600">
            Record a call, email, meeting or note against a lead, opportunity or client.
          </p>
          <div className="mt-4">
            <ActivityForm
              clients={activityTargets.clients}
              leads={activityTargets.leads}
              opportunities={activityTargets.opportunities}
            />
          </div>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Link
          className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm transition hover:border-zinc-400"
          href="/admin/crm/leads"
        >
          <p className="font-semibold text-zinc-950">Leads</p>
          <p className="mt-1 text-sm text-zinc-600">
            Prospects before they become clients ({openLeadsResult.count ?? 0} open)
          </p>
        </Link>
        <Link
          className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm transition hover:border-zinc-400"
          href="/admin/crm/opportunities"
        >
          <p className="font-semibold text-zinc-950">Opportunities</p>
          <p className="mt-1 text-sm text-zinc-600">
            Sales pipeline and deal tracking ({openOpportunitiesResult.count ?? 0} open)
          </p>
        </Link>
        <Link
          className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm transition hover:border-zinc-400"
          href="/admin/crm/contracts"
        >
          <p className="font-semibold text-zinc-950">Contracts</p>
          <p className="mt-1 text-sm text-zinc-600">
            Agreements, renewals and signature status ({contractsResult.count ?? 0} total)
          </p>
        </Link>
      </div>

      {profile.role === "employee" && (
        <EmptyState
          title="Read-only access"
          description="Your role can view the pipeline and log activities. Managers and administrators create and update CRM records."
        />
      )}
    </div>
  );
}
