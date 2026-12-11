import { Suspense } from "react";
import { requireAdminProfile } from "@/lib/auth/guards";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import { serviceCategoryLabels } from "@/lib/admin/services";
import { ServiceForm } from "./service-form";

export const instant = false;

export const metadata = {
  title: "Services | Quozira Workspace",
};

export default function ServicesPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading services...</p>}>
      <ServicesContent />
    </Suspense>
  );
}

async function ServicesContent() {
  await requireAdminProfile();
  if (!isPhase4Enabled()) notFound();
  const supabase = await createSupabaseServerClient();
  const [servicesResult, rateCardsResult] = await Promise.all([
    supabase
      .from("services")
      .select("id, name, category, description, active")
      .order("name", { ascending: true }),
    supabase.rpc("admin_service_rate_cards"),
  ]);

  if (servicesResult.error) {
    throw servicesResult.error;
  }
  if (rateCardsResult.error) {
    throw rateCardsResult.error;
  }

  const rateByServiceId = new Map(
    rateCardsResult.data.map((rateCard) => [
      rateCard.id,
      rateCard.hourly_rate_usd,
    ])
  );
  const services = servicesResult.data.map((service) => {
    const hourlyRateUsd = rateByServiceId.get(service.id);
    if (hourlyRateUsd === undefined) {
      throw new Error("A service rate could not be loaded for administration.");
    }

    return { ...service, hourlyRateUsd };
  });

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Administration
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Services catalogue
        </h1>
        <p className="max-w-3xl text-sm leading-6 text-zinc-600">
          Manage service descriptions and approved hourly rates. Rates are
          restricted to administrators and are not shown to clients or
          employees.
        </p>
      </header>

      <section className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
        <div>
          <h2 className="text-lg font-semibold">Add a service</h2>
          <p className="mt-1 text-sm text-zinc-600">
            No sample services or prices are preloaded. Add only approved
            catalogue information.
          </p>
        </div>
        <ServiceForm />
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Existing services</h2>
        {services.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-sm text-zinc-600">
            No services have been added.
          </p>
        ) : (
          <div className="space-y-4">
            {services.map((service) => (
              <article
                className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6"
                key={service.id}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold">{service.name}</h3>
                    <p className="mt-1 text-sm text-zinc-600">
                      {serviceCategoryLabels[service.category]} ·{" "}
                      {service.active ? "Active" : "Inactive"} · USD{" "}
                      {service.hourlyRateUsd.toFixed(2)} / hour
                    </p>
                  </div>
                </div>
                <ServiceForm
                  service={{
                    ...service,
                    hourlyRateUsd: service.hourlyRateUsd,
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
