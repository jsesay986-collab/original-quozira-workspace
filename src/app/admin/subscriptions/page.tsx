import { Suspense } from "react";
import { requireAdminProfile } from "@/lib/auth/guards";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SubscriptionForm } from "./subscription-form";
import { subscriptionStatusLabels } from "@/lib/admin/subscriptions";
import { notFound } from "next/navigation";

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
  await requireAdminProfile();
  if (!isPhase4Enabled()) notFound();
  const supabase = await createSupabaseServerClient();
  const [
    clientsResult,
    clientDetailsResult,
    servicesResult,
    serviceRatesResult,
    subscriptionsResult,
    subscriptionRatesResult,
  ] = await Promise.all([
    supabase.from("clients").select("id, company_name").order("company_name"),
    supabase.from("client_staff_details").select("client_id, status"),
    supabase.from("services").select("id, name, active").order("name"),
    supabase.rpc("admin_service_rate_cards"),
    supabase
      .from("client_subscriptions")
      .select(
        "id, client_id, service_id, hours_per_month, start_date, end_date, status"
      )
      .order("start_date", { ascending: false }),
    supabase.rpc("admin_subscription_rate_cards"),
  ]);

  if (clientsResult.error) throw clientsResult.error;
  if (clientDetailsResult.error) throw clientDetailsResult.error;
  if (servicesResult.error) throw servicesResult.error;
  if (serviceRatesResult.error) throw serviceRatesResult.error;
  if (subscriptionsResult.error) throw subscriptionsResult.error;
  if (subscriptionRatesResult.error) throw subscriptionRatesResult.error;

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
  const subscriptions = subscriptionsResult.data.map((subscription) => {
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
      monthlyCostUsd: rate.monthly_cost_usd,
    };
  });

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
          Record active service agreements, monthly hours and approved rate
          snapshots. Monthly values are recordkeeping estimates only; this
          module does not invoice or charge clients.
        </p>
      </header>

      <section className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
        <div>
          <h2 className="text-lg font-semibold">Add a subscription</h2>
          <p className="mt-1 text-sm leading-6 text-zinc-600">
            Only active client companies and active services with an approved
            non-zero rate can be selected. The current service rate is saved as
            an immutable-in-history snapshot for this agreement.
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
                      {subscriptionStatusLabels[subscription.status]}
                    </p>
                  </div>
                  <p className="text-sm text-zinc-700">
                    Estimated monthly value:{" "}
                    <span className="font-semibold">
                      USD {subscription.monthlyCostUsd.toFixed(2)}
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
