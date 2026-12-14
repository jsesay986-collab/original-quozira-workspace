import { io } from "next/cache";
import { notFound } from "next/navigation";
import {
  acknowledgePolicy,
  createPolicy,
  updatePolicyStatus,
} from "@/app/admin/office/policies/actions";
import { requireStaffProfile } from "@/lib/auth/guards";
import { isOfficeAdminEnabled } from "@/lib/office/availability";
import {
  canManageOffice,
  policyCategoryLabels,
  policyStatusLabels,
} from "@/lib/office/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  OfficePolicyCategory,
  OfficePolicyStatus,
} from "@/lib/supabase/database.types";

type PoliciesPageProps = PageProps<"/admin/office/policies">;

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:border-zinc-500 focus:outline-none";
const labelClass = "mb-1 block text-xs font-medium text-zinc-600";
const buttonClass =
  "rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50";
const smallButtonClass =
  "rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50";

export default async function PoliciesPage({
  searchParams,
}: PoliciesPageProps) {
  await io();
  const params = await searchParams;
  if (!isOfficeAdminEnabled()) notFound();

  const profile = await requireStaffProfile();
  const manager = canManageOffice(profile.role);
  const supabase = await createSupabaseServerClient();

  const policiesResult = await supabase
    .from("office_policies")
    .select("*")
    .order("effective_date", { ascending: false })
    .order("version", { ascending: false })
    .limit(500);

  if (policiesResult.error) throw policiesResult.error;
  const policies = policiesResult.data;

  const acksResult = await supabase
    .from("office_policy_acknowledgements")
    .select("policy_id, policy_version, profile_id, acknowledged_at")
    .limit(5000);

  if (acksResult.error) throw acksResult.error;
  const acks = acksResult.data;

  // Staff headcount per currency-independent role for acknowledgement progress.
  const { data: staffProfiles, error: staffError } = await supabase
    .from("profiles")
    .select("id, role, status")
    .in("role", ["super_admin", "admin", "manager", "employee", "accountant"])
    .eq("status", "active");

  if (staffError) throw staffError;
  const staffCount = (staffProfiles ?? []).length;

  const acksByPolicy = new Map<string, typeof acks>();
  for (const a of acks) {
    const key = `${a.policy_id}:${a.policy_version}`;
    const list = acksByPolicy.get(key) ?? [];
    list.push(a);
    acksByPolicy.set(key, list);
  }

  const myAcks = new Set(
    acks
      .filter((a) => a.profile_id === profile.id)
      .map((a) => `${a.policy_id}:${a.policy_version}`)
  );

  const published = policies.filter((p) => p.status === "published");
  const others = policies.filter((p) => p.status !== "published");

  const policyCard = (p: (typeof policies)[number]) => {
    const key = `${p.id}:${p.version}`;
    const policyAcks = acksByPolicy.get(key) ?? [];
    const acknowledged = myAcks.has(key);
    const canAck = p.status === "published" && !acknowledged;
    return (
      <li
        key={p.id}
        className="rounded-xl border border-zinc-200 bg-white p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-zinc-900">{p.title}</p>
              <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700">
                {policyCategoryLabels[p.category]}
              </span>
              <span
                className={
                  p.status === "published"
                    ? "rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800"
                    : p.status === "draft"
                      ? "rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800"
                      : "rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-600"
                }
              >
                {policyStatusLabels[p.status]}
              </span>
              <span className="text-xs text-zinc-500">
                v{p.version} · effective {p.effective_date}
              </span>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-zinc-700">
              {p.body}
            </p>
            <p className="mt-2 text-xs text-zinc-500">
              {policyAcks.length} of {staffCount} staff acknowledged this
              version
              {manager && policyAcks.length > 0
                ? ` · latest ${new Date(
                    Math.max(
                      ...policyAcks.map((a) =>
                        Date.parse(a.acknowledged_at)
                      )
                    )
                  ).toLocaleDateString()}`
                : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {acknowledged && (
              <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-800">
                Acknowledged
              </span>
            )}
            {canAck && (
              <form action={acknowledgePolicy}>
                <input type="hidden" name="policy_id" value={p.id} />
                <input
                  type="hidden"
                  name="policy_version"
                  value={p.version}
                />
                <button type="submit" className={buttonClass}>
                  Acknowledge
                </button>
              </form>
            )}
            {manager && p.status === "draft" && (
              <form action={updatePolicyStatus}>
                <input type="hidden" name="id" value={p.id} />
                <input
                  type="hidden"
                  name="status"
                  value="published"
                />
                <button type="submit" className={smallButtonClass}>
                  Publish
                </button>
              </form>
            )}
            {manager && p.status === "published" && (
              <form action={updatePolicyStatus}>
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="status" value="archived" />
                <button
                  type="submit"
                  className="rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Archive
                </button>
              </form>
            )}
            {manager && p.status === "archived" && (
              <form action={updatePolicyStatus}>
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="status" value="published" />
                <button type="submit" className={smallButtonClass}>
                  Republish
                </button>
              </form>
            )}
          </div>
        </div>
      </li>
    );
  };

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Office
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Policies &amp; acknowledgements
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
          Company policies are versioned — publish a new version instead of
          editing a published one. Every staff member acknowledges the version
          they have read.
        </p>
      </header>

      {params.message && (
        <p
          className={
            params.kind === "error"
              ? "rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
              : "rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
          }
          role={params.kind === "error" ? "alert" : "status"}
        >
          {params.message}
        </p>
      )}

      {manager && (
        <form
          action={createPolicy}
          className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5"
        >
          <h2 className="text-base font-semibold">Add a policy</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className={labelClass} htmlFor="pol-title">
                Title
              </label>
              <input
                id="pol-title"
                name="title"
                required
                maxLength={200}
                className={inputClass}
                placeholder="e.g. Remote work policy"
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="pol-category">
                Category
              </label>
              <select
                id="pol-category"
                name="category"
                className={inputClass}
                defaultValue="general"
              >
                {(
                  Object.keys(policyCategoryLabels) as OfficePolicyCategory[]
                ).map((c) => (
                  <option key={c} value={c}>
                    {policyCategoryLabels[c]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="pol-effective">
                Effective date
              </label>
              <input
                id="pol-effective"
                name="effective_date"
                type="date"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="pol-version">
                Version
              </label>
              <input
                id="pol-version"
                name="version"
                type="number"
                min={1}
                className={inputClass}
                placeholder="1"
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="pol-status">
                Status
              </label>
              <select
                id="pol-status"
                name="status"
                className={inputClass}
                defaultValue="published"
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelClass} htmlFor="pol-body">
              Policy text
            </label>
            <textarea
              id="pol-body"
              name="body"
              required
              rows={8}
              maxLength={50000}
              className={inputClass}
              placeholder="Write the full policy text…"
            />
          </div>
          <button type="submit" className={buttonClass}>
            Save policy
          </button>
        </form>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Published policies</h2>
        {published.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600">
            No published policies yet.
          </p>
        ) : (
          <ul className="space-y-3">{published.map(policyCard)}</ul>
        )}
      </section>

      {manager && others.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Drafts &amp; archived</h2>
          <ul className="space-y-3">{others.map(policyCard)}</ul>
        </section>
      )}
    </div>
  );
}
