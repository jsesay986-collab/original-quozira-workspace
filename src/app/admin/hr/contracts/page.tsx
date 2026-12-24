import { io } from "next/cache";
import { notFound } from "next/navigation";
import { requireStaffProfile } from "@/lib/auth/guards";
import { isHrLifecycleEnabled } from "@/lib/hr/lifecycle-availability";
import { canManageHr } from "@/lib/hr/lifecycle";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createStageContract } from "@/app/admin/hr/contract-actions";

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900";

export default async function HrContractsPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; kind?: string }>;
}) {
  await io();
  if (!isHrLifecycleEnabled()) notFound();
  const profile = await requireStaffProfile();
  if (!canManageHr(profile.role)) notFound();
  const query = await searchParams;
  const supabase = await createSupabaseServerClient();
  const [{ data: contracts, error }, { data: managers }] = await Promise.all([
    supabase
      .from("hr_stage_contracts")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("profiles")
      .select("id, full_name, email")
      .eq("role", "manager")
      .eq("status", "active")
      .order("full_name"),
  ]);
  if (error) {
    const missingContractTable =
      error.code === "PGRST205" ||
      /hr_stage_contracts|relation .* does not exist/i.test(error.message);
    if (!missingContractTable) throw error;
    return (
      <div className="space-y-6">
        <header>
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
            Human resources
          </p>
          <h1 className="mt-2 text-3xl font-semibold">Employee contracts</h1>
        </header>
        <section className="rounded-xl border border-amber-300 bg-amber-50 p-5">
          <h2 className="text-lg font-semibold text-amber-950">
            Contracts database setup is required
          </h2>
          <p className="mt-2 text-sm leading-6 text-amber-950">
            The live workspace database does not have the HR stage-contract table yet.
            Apply <code>supabase/migrations/20261224000000_hr_stage_contracts.sql</code>
            to the Supabase project, then reload this page.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">Human resources</p>
        <h1 className="mt-2 text-3xl font-semibold">Employee contracts</h1>
        <p className="mt-2 text-sm text-zinc-600">
          Create and download stage contracts. Assigned managers can access contracts assigned to them.
        </p>
      </header>

      {query.message && (
        <p className={query.kind === "error" ? "rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" : "rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"}>
          {query.message}
        </p>
      )}

      <section className="rounded-xl border border-zinc-200 bg-white p-5">
        <h2 className="text-lg font-semibold">New employee contract</h2>
        <form action={createStageContract} className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="space-y-1 text-sm font-medium md:col-span-2">
            Contract type
            <select className={inputClass} name="contract_type" required defaultValue="">
              <option value="" disabled>Select a contract type</option>
              <option>Internship / stage</option>
              <option>Permanent / CDI</option>
              <option>Fixed-term / CDD</option>
              <option>Probation / trial</option>
              <option>Consultancy / service</option>
              <option>Part-time</option>
              <option>Temporary / casual</option>
            </select>
          </label>
          {[
            ["contract_number", "Contract number", "text", true],
            ["employee_name", "Nom", "text", true],
            ["first_name", "Prénom", "text", false],
            ["position", "Position / role", "text", true],
            ["start_date", "Start date", "date", true],
            ["end_date", "End date", "date", true],
            ["sex", "Sex", "text", false],
            ["birth_date", "Date of birth", "date", false],
            ["birth_place", "Place of birth", "text", false],
            ["marital_status", "Marital status", "text", false],
            ["nationality", "Nationality", "text", false],
            ["id_number", "CNI / passport number", "text", false],
            ["nationality_detail", "Filiation", "text", false],
            ["address", "CNI / passport address", "text", false],
            ["residence", "Home address", "text", false],
            ["education_level", "Education level", "text", false],
            ["institution", "Educational institution", "text", false],
            ["monthly_allowance", "Monthly allowance", "number", false],
            ["currency", "Currency", "text", false],
          ].map(([name, label, type, required]) => (
            <label className="space-y-1 text-sm font-medium" key={String(name)}>
              {String(label)}
              <input className={inputClass} name={String(name)} required={required === true} type={String(type)} defaultValue={name === "currency" ? "XOF" : undefined} />
            </label>
          ))}
          <label className="space-y-1 text-sm font-medium md:col-span-2">
            Assigned manager <span className="font-normal text-zinc-500">(optional)</span>
            <select className={inputClass} name="manager_id">
              <option value="">No manager assigned</option>
              {(managers ?? []).map((manager) => (
                <option key={manager.id} value={manager.id}>{manager.full_name || manager.email}</option>
              ))}
            </select>
          </label>
          <div className="md:col-span-2 space-y-4 border-t border-zinc-200 pt-5">
            <h3 className="text-base font-semibold">Contract articles — French and English</h3>
            <p className="text-sm text-zinc-600">
              Enter the contract wording in both languages. When downloading, choose English or French; the PDF will print only the selected language.
            </p>
            {Array.from({ length: 12 }, (_, index) => index + 1).map((number) => (
              <fieldset className="grid gap-3 rounded-lg border border-zinc-200 p-4 md:grid-cols-2" key={number}>
                <legend className="px-2 text-sm font-semibold">Article {number}</legend>
                <label className="space-y-1 text-sm font-medium">
                  Français
                  <textarea
                    className={`${inputClass} min-h-28`}
                    name={`article_${number}_fr`}
                    rows={4}
                  />
                </label>
                <label className="space-y-1 text-sm font-medium">
                  English
                  <textarea
                    className={`${inputClass} min-h-28`}
                    name={`article_${number}_en`}
                    rows={4}
                  />
                </label>
              </fieldset>
            ))}
          </div>
          <div className="md:col-span-2">
            <button className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white" type="submit">
              Create contract
            </button>
          </div>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Contracts</h2>
        {(contracts ?? []).length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 p-5 text-sm text-zinc-600">No contracts yet.</p>
        ) : (
          (contracts ?? []).map((contract) => (
            <article className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4" key={contract.id}>
              <div>
                <p className="font-semibold">{contract.employee_name}</p>
                <p className="text-sm text-zinc-600">{contract.contract_number} · {contract.contract_type} · {contract.position} · {contract.status}</p>
              </div>
              <div className="flex gap-3">
                <a
                  className="text-sm font-medium underline"
                  download
                  href={`/api/admin/hr/contracts/${contract.id}/pdf?lang=en`}
                >
                  Download English PDF
                </a>
                <a
                  className="text-sm font-medium underline"
                  download
                  href={`/api/admin/hr/contracts/${contract.id}/pdf?lang=fr`}
                >
                  Télécharger PDF français
                </a>
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
