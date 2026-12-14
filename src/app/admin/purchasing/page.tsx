import { io } from "next/cache";
import { notFound } from "next/navigation";
import {
  createPurchaseRequest,
  decidePurchaseRequest,
  submitPurchaseRequest,
} from "@/app/admin/purchasing/actions";
import { requireStaffProfile } from "@/lib/auth/guards";
import { isPurchasingEnabled } from "@/lib/purchasing/availability";
import {
  canManagePurchasing,
  requestStatusLabels,
  requestUrgencyLabels,
} from "@/lib/purchasing/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type RequestsPageProps = PageProps<"/admin/purchasing">;

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:border-zinc-500 focus:outline-none";
const labelClass = "mb-1 block text-xs font-medium text-zinc-600";
const buttonClass =
  "rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50";
const smallButtonClass =
  "rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50";

const decisionOptions = [
  { status: "approved", label: "Approve" },
  { status: "rejected", label: "Reject" },
  { status: "ordered", label: "Mark ordered" },
  { status: "received", label: "Mark received" },
  { status: "closed", label: "Close" },
] as const;

const allowedNext: Record<string, string[]> = {
  submitted: ["approved", "rejected"],
  approved: ["ordered"],
  ordered: ["received"],
  received: ["closed"],
};

export default async function PurchaseRequestsPage({
  searchParams,
}: RequestsPageProps) {
  await io();
  const params = await searchParams;
  if (!isPurchasingEnabled()) notFound();

  const profile = await requireStaffProfile();
  const manager = canManagePurchasing(profile.role);
  const supabase = await createSupabaseServerClient();

  const [requestsResult, suppliersResult] = await Promise.all([
    supabase
      .from("purchase_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(300),
    supabase
      .from("suppliers")
      .select("id, name")
      .eq("status", "active")
      .order("name")
      .limit(500),
  ]);

  if (requestsResult.error) throw requestsResult.error;
  if (suppliersResult.error) throw suppliersResult.error;

  const requests = requestsResult.data;
  const suppliers = suppliersResult.data;

  const profileIds = new Set<string>();
  for (const r of requests) {
    profileIds.add(r.requester_id);
    if (r.decided_by) profileIds.add(r.decided_by);
  }

  const namesById = new Map<string, string>();
  if (profileIds.size > 0) {
    const { data: profiles, error } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("id", [...profileIds]);
    if (error) throw error;
    for (const p of profiles ?? []) {
      namesById.set(p.id, p.full_name ?? p.email);
    }
  }
  const supplierNames = new Map(suppliers.map((s) => [s.id, s.name]));

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Purchasing
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Purchase requests
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
          Request goods and services the company needs. Submit a request, then a
          manager approves or rejects it. Approved requests move through
          ordering, receipt, and closure.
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

      <form
        action={createPurchaseRequest}
        className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5"
      >
        <h2 className="text-base font-semibold">New purchase request</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <label className={labelClass} htmlFor="pr-description">
              Item or service
            </label>
            <input
              id="pr-description"
              name="description"
              required
              maxLength={2000}
              className={inputClass}
              placeholder="e.g. Accounting software annual licence"
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="pr-quantity">
              Quantity
            </label>
            <input
              id="pr-quantity"
              name="quantity"
              inputMode="decimal"
              className={inputClass}
              placeholder="1"
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="pr-cost">
              Estimated cost
            </label>
            <input
              id="pr-cost"
              name="estimated_cost"
              inputMode="decimal"
              className={inputClass}
              placeholder="0.00"
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="pr-currency">
              Currency
            </label>
            <input
              id="pr-currency"
              name="currency"
              required
              maxLength={3}
              defaultValue="USD"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="pr-urgency">
              Urgency
            </label>
            <select id="pr-urgency" name="urgency" className={inputClass}>
              {(Object.keys(requestUrgencyLabels) as (keyof typeof requestUrgencyLabels)[]).map(
                (key) => (
                  <option key={key} value={key}>
                    {requestUrgencyLabels[key]}
                  </option>
                )
              )}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="pr-department">
              Department
            </label>
            <input
              id="pr-department"
              name="department"
              maxLength={120}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="pr-supplier">
              Preferred supplier
            </label>
            <select
              id="pr-supplier"
              name="preferred_supplier_id"
              className={inputClass}
              defaultValue=""
            >
              <option value="">None</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className={labelClass} htmlFor="pr-reason">
            Business reason
          </label>
          <textarea
            id="pr-reason"
            name="business_reason"
            required
            rows={2}
            maxLength={2000}
            className={inputClass}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" name="submit" value="on" className={buttonClass}>
            Submit request
          </button>
          <button
            type="submit"
            className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
          >
            Save as draft
          </button>
        </div>
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Requests</h2>
        {requests.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600">
            No purchase requests yet.
          </p>
        ) : (
          <ul className="space-y-3">
            {requests.map((r) => {
              const mine = r.requester_id === profile.id;
              const nextStatuses = manager ? (allowedNext[r.status] ?? []) : [];
              return (
                <li
                  key={r.id}
                  className="rounded-xl border border-zinc-200 bg-white p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-zinc-900">
                        {r.request_number} — {r.description}
                      </p>
                      <p className="mt-1 text-sm text-zinc-600">
                        {r.quantity !== null ? `${r.quantity} × ` : ""}
                        {r.estimated_cost !== null
                          ? `${r.estimated_cost} ${r.currency}`
                          : "Cost not estimated"}
                        {" · "}
                        {requestUrgencyLabels[r.urgency]}
                        {r.department ? ` · ${r.department}` : ""}
                        {r.preferred_supplier_id
                          ? ` · Prefers ${supplierNames.get(r.preferred_supplier_id) ?? "a supplier"}`
                          : ""}
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">
                        Requested by {namesById.get(r.requester_id) ?? "unknown"}{" "}
                        on {new Date(r.created_at).toLocaleDateString()}
                        {r.decided_by
                          ? ` · Decided by ${namesById.get(r.decided_by) ?? "unknown"}`
                          : ""}
                        {r.decision_note ? ` · “${r.decision_note}”` : ""}
                      </p>
                      <p className="mt-2 text-sm text-zinc-600">
                        {r.business_reason}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700">
                        {requestStatusLabels[r.status]}
                      </span>
                      {mine && r.status === "draft" && (
                        <form action={submitPurchaseRequest}>
                          <input type="hidden" name="id" value={r.id} />
                          <button type="submit" className={smallButtonClass}>
                            Submit
                          </button>
                        </form>
                      )}
                      {nextStatuses.length > 0 && (
                        <form
                          action={decidePurchaseRequest}
                          className="flex flex-wrap items-center gap-1"
                        >
                          <input type="hidden" name="id" value={r.id} />
                          <input
                            name="decision_note"
                            placeholder="Note (required to reject)"
                            maxLength={2000}
                            className="w-44 rounded-md border border-zinc-300 px-2 py-1 text-xs"
                          />
                          {nextStatuses.map((status) => (
                            <button
                              key={status}
                              type="submit"
                              name="status"
                              value={status}
                              className={
                                status === "rejected"
                                  ? "rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                                  : smallButtonClass
                              }
                            >
                              {decisionOptions.find(
                                (o) => o.status === status
                              )?.label ?? status}
                            </button>
                          ))}
                        </form>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
