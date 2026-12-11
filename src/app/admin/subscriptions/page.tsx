import { Suspense } from "react";
import { requireAdminProfile } from "@/lib/auth/guards";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import { isStaffWorkTrackingEnabled } from "@/lib/staff-work-tracking/availability";
import { userHasFinanceAccess } from "@/lib/finance/access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SubscriptionForm } from "./subscription-form";
import { subscriptionStatusLabels } from "@/lib/admin/subscriptions";
import { notFound } from "next/navigation";
import { ServicePackageForm } from "./service-package-form";

export const instant = false;

export const metadata = {
  title: "Subscriptions | Quozira Workspace",
};

export default function SubscriptionsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading subscriptions...</p>}>
      <SubscriptionsContent />
    </Suspense>
  );
}

async function SubscriptionsContent() {
  const profile = await requireAdminProfile();
  if (!isPhase4Enabled()) notFound();
  const servicePackagesEnabled = isStaffWorkTrackingEnabled();
  const canViewFinance = servicePackagesEnabled
    ? await userHasFinanceAccess(profile, "view")
    : false;
  const canCreatePackage = servicePackagesEnabled
    ? await userHasFinanceAccess(profile, "full")
    : false;
  const supabase = await createSupabaseServerClient();
  const [
    clientsResult,
    clientDetailsResult,
    servicesResult,
    serviceRatesResult,
    subscriptionRatesResult,
  ] = await Promise.all([
    supabase.from("clients").select("id, company_name").order("company_name"),
    supabase.from("client_staff_details").select("client_id, status"),
    supabase.from("services").select("id, name, active").order("name"),
    supabase.rpc("admin_service_rate_cards"),
    supabase.rpc("admin_subscription_rate_cards"),
  ]);

  if (clientsResult.error) throw clientsResult.error;
  if (clientDetailsResult.error) throw clientDetailsResult.error;
  if (servicesResult.error) throw servicesResult.error;
  if (serviceRatesResult.error) throw serviceRatesResult.error;
  if (subscriptionRatesResult.error) throw subscriptionRatesResult.error;

  let subscriptionData;
  if (servicePackagesEnabled) {
    const result = await supabase
      .from("client_subscriptions")
      .select(
        "id, client_id, service_id, hours_per_month, start_date, end_date, status, billing_cycle, activation_invoice_id, assigned_agent_id"
      )
      .order("start_date", { ascending: false });
    if (result.error) throw result.error;
    subscriptionData = result.data;
  } else {
    const result = await supabase
      .from("client_subscriptions")
      .select(
        "id, client_id, service_id, hours_per_month, start_date, end_date, status"
      )
      .order("start_date", { ascending: false });
    if (result.error) throw result.error;
    subscriptionData = result.data.map((subscription) => ({
      ...subscription,
      billing_cycle: "monthly" as const,
      activation_invoice_id: null,
      assigned_agent_id: null,
    }));
  }

  const agentResult = servicePackagesEnabled
    ? await supabase
        .from("profiles")
        .select("id, full_name, role, job_title")
        .eq("status", "active")
        .in("role", ["manager", "employee"])
        .order("full_name")
    : null;
  if (agentResult?.error) throw agentResult.error;

  const invoiceIds = subscriptionData.flatMap((subscription) =>
    subscription.activation_invoice_id
      ? [subscription.activation_invoice_id]
      : []
  );
  const invoiceResult =
    canViewFinance && invoiceIds.length > 0
      ? await supabase
          .from("invoices")
          .select("id, invoice_number, status, balance_due")
          .in("id", invoiceIds)
      : null;
  if (invoiceResult?.error) throw invoiceResult.error;

  const clientById = new Map(
    clientsResult.data.map((client) => [client.id, client])
  );
  const clientStatusById = new Map(
    clientDetailsResult.data.map((details) => [details.client_id, details.status])
  );
  const serviceById = new Map(
    servicesResult.data.map((service) => [service.id, service])
  );
  const serviceRateById = new Map(
    serviceRatesResult.data.map((rate) => [rate.id, rate.hourly_rate_usd])
  );
  const subscriptionRateById = new Map(
    subscriptionRatesResult.data.map((rate) => [rate.id, rate])
  );
  const invoiceById = new Map(
    (invoiceResult?.data ?? []).map((invoice) => [invoice.id, invoice])
  );
  const activeClients = clientsResult.data
    .filter((client) => clientStatusById.get(client.id) === "active")
    .map((client) => ({
      id: client.id,
      companyName: client.company_name,
    }));
  const availableServices = servicesResult.data
    .filter(
      (service) =>
        service.active && (serviceRateById.get(service.id) ?? 0) > 0
    )
    .map((service) => {
      const hourlyRateUsd = serviceRateById.get(service.id);
      if (hourlyRateUsd === undefined) {
        throw new Error("An active service rate could not be loaded.");
      }

      return {
        id: service.id,
        name: service.name,
        hourlyRateUsd,
      };
    });
  const agents = (agentResult?.data ?? []).map((agent) => ({
    id: agent.id,
    label: `${agent.full_name ?? agent.job_title ?? "Staff member"} — ${agent.role}`,
  }));
  const agentLabelById = new Map(agents.map((agent) => [agent.id, agent.label]));
  const subscriptions = subscriptionData.map((subscription) => {
    const client = clientById.get(subscription.client_id);
    const service = serviceById.get(subscription.service_id);
    const rate = subscriptionRateById.get(subscription.id);

    if (!client || !service || !rate) {
      throw new Error(
        "A subscription is missing its company, service, or rate snapshot."
      );
    }

    return {
      ...subscription,
      clientName: client.company_name,
      serviceName: service.name,
      hourlyRateUsd: rate.hourly_rate_usd,
      packageValueUsd:
        Number(subscription.hours_per_month) * rate.hourly_rate_usd,
      agentLabel: subscription.assigned_agent_id
        ? agentLabelById.get(subscription.assigned_agent_id) ?? "Assigned agent"
        : null,
      invoice: subscription.activation_invoice_id
        ? invoiceById.get(subscription.activation_invoice_id) ?? null
        : null,
    };
  });
  const today = new Date().toISOString().slice(0, 10);
  const dueDate = new Date(`${today}T00:00:00.000Z`);
  dueDate.setUTCDate(dueDate.getUTCDate() + 30);

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Administration
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Client subscriptions
        </h1>
        <p className="max-w-3xl text-sm leading-6 text-zinc-600">
          {servicePackagesEnabled
            ? "Configure monthly or one-time service hours, assign an agent, and issue an invoice to the client portal. Hours unlock only after Finance approves full payment."
            : "Record active service agreements, monthly hours and approved rate snapshots. These values are recordkeeping estimates only; service-package invoicing is not enabled."}
        </p>
      </header>

      <section className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
        <div>
          <h2 className="text-lg font-semibold">
            {servicePackagesEnabled ? "Create a service package" : "Add a subscription"}
          </h2>
          <p className="mt-1 text-sm leading-6 text-zinc-600">
            {servicePackagesEnabled
              ? "Choose the client, included hours, renewal type and assigned agent. The invoice is created and delivered in the client portal in the same transaction."
              : "Only active client companies and active services with an approved non-zero rate can be selected. The current service rate is saved as a rate snapshot."}
          </p>
        </div>
        {activeClients.length === 0 ? (
          <p className="text-sm text-zinc-600">
            There are no active client companies available for a subscription.
          </p>
        ) : availableServices.length === 0 ? (
          <p className="text-sm text-zinc-600">
            No active service has an approved non-zero rate. Set an approved
            rate in the Services catalogue before adding a subscription.
          </p>
        ) : servicePackagesEnabled ? (
          !canCreatePackage ? (
            <p className="text-sm leading-6 text-zinc-600">
              Creating an invoiced package requires active administrator access
              and full Finance access with MFA.
            </p>
          ) : agents.length === 0 ? (
            <p className="text-sm text-zinc-600">
              No active managers or employees are available to assign to a service package.
            </p>
          ) : (
            <ServicePackageForm
              agents={agents}
              clients={activeClients}
              defaultDueDate={dueDate.toISOString().slice(0, 10)}
              defaultStartDate={today}
              services={availableServices}
            />
          )
        ) : (
          <SubscriptionForm
            clients={activeClients}
            services={availableServices}
          />
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Existing subscriptions</h2>
        {subscriptions.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-sm text-zinc-600">
            No subscriptions have been added.
          </p>
        ) : (
          <div className="space-y-4">
            {subscriptions.map((subscription) => (
              <article
                className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6"
                key={subscription.id}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">{subscription.clientName}</h3>
                    <p className="mt-1 text-sm text-zinc-600">
                      {subscription.serviceName} ·{" "}
                      {subscription.billing_cycle === "one_time"
                        ? "One-time package"
                        : "Monthly allowance"}{" "}
                      ·{" "}
                      {subscription.status === "paused" &&
                      subscription.activation_invoice_id
                        ? "Awaiting payment"
                        : subscriptionStatusLabels[subscription.status]}
                    </p>
                    {subscription.activation_invoice_id && (
                      <p className="mt-1 text-xs text-zinc-500">
                        {subscription.invoice
                          ? `Invoice ${subscription.invoice.invoice_number} · ${subscription.invoice.status}`
                          : "Invoice issued to client portal"}
                      </p>
                    )}
                    {subscription.agentLabel && (
                      <p className="mt-1 text-xs text-zinc-500">
                        Agent: {subscription.agentLabel}
                      </p>
                    )}
                  </div>
                  <p className="text-sm text-zinc-700">
                    {subscription.billing_cycle === "one_time"
                      ? "Package value: "
                      : "Monthly value: "}
                    <span className="font-semibold">
                      USD {subscription.packageValueUsd.toFixed(2)}
                    </span>
                  </p>
                </div>
                <SubscriptionForm
                  subscription={{
                    id: subscription.id,
                    hoursPerMonth: subscription.hours_per_month,
                    hourlyRateUsd: subscription.hourlyRateUsd,
                    startDate: subscription.start_date,
                    endDate: subscription.end_date,
                    status: subscription.status,
                    billingCycle: subscription.billing_cycle,
                    packageLinked: Boolean(subscription.activation_invoice_id),
                  }}
                />
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
