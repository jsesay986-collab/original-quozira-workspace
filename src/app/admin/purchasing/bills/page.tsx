import { io } from "next/cache";
import { notFound } from "next/navigation";
import {
  createSupplierBill,
  recordSupplierPayment,
  updateSupplierBillStatus,
} from "@/app/admin/purchasing/actions";
import { requireStaffProfile } from "@/lib/auth/guards";
import { isPurchasingEnabled } from "@/lib/purchasing/availability";
import {
  billStatusLabels,
  canManagePurchasing,
  paymentMethodLabels,
} from "@/lib/purchasing/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type BillsPageProps = PageProps<"/admin/purchasing/bills">;

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:border-zinc-500 focus:outline-none";
const labelClass = "mb-1 block text-xs font-medium text-zinc-600";
const buttonClass =
  "rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50";
const smallButtonClass =
  "rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50";

export default async function SupplierBillsPage({
  searchParams,
}: BillsPageProps) {
  await io();
  const params = await searchParams;
  if (!isPurchasingEnabled()) notFound();

  const profile = await requireStaffProfile();
  const manager = canManagePurchasing(profile.role);
  const supabase = await createSupabaseServerClient();

  const today = new Date().toISOString().slice(0, 10);

  const [billsResult, suppliersResult, requestsResult, paymentsResult] =
    await Promise.all([
      supabase
        .from("supplier_bills")
        .select("*")
        .order("due_date", { ascending: true })
        .limit(300),
      supabase
        .from("suppliers")
        .select("id, name, currency")
        .eq("status", "active")
        .order("name")
        .limit(500),
      supabase
        .from("purchase_requests")
        .select("id, request_number, description")
        .in("status", ["approved", "ordered", "received", "closed"])
        .order("created_at", { ascending: false })
        .limit(300),
      supabase
        .from("supplier_payments")
        .select("*")
        .order("paid_on", { ascending: false })
        .limit(200),
    ]);

  if (billsResult.error) throw billsResult.error;
  if (suppliersResult.error) throw suppliersResult.error;
  if (requestsResult.error) throw requestsResult.error;
  if (paymentsResult.error) throw paymentsResult.error;

  const bills = billsResult.data;
  const suppliers = suppliersResult.data;
  const requests = requestsResult.data;
  const payments = paymentsResult.data;

  const supplierNames = new Map(suppliers.map((s) => [s.id, s.name]));
  const requestLabels = new Map(
    requests.map((r) => [r.id, `${r.request_number} — ${r.description}`])
  );

  const outstanding = bills.filter(
    (b) =>
      (b.status === "approved" || b.status === "partially_paid") &&
      b.amount_paid < b.amount
  );
  const overdue = outstanding.filter((b) => b.due_date < today);

  const paymentsByBill = new Map<string, typeof payments>();
  for (const p of payments) {
    if (!p.bill_id) continue;
    const list = paymentsByBill.get(p.bill_id) ?? [];
    list.push(p);
    paymentsByBill.set(p.bill_id, list);
  }

  const profileIds = new Set<string>();
  for (const p of payments) profileIds.add(p.recorded_by);
  for (const b of bills) {
    if (b.approved_by) profileIds.add(b.approved_by);
  }
  const namesById = new Map<string, string>();
  if (profileIds.size > 0) {
    const { data: profiles, error } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("id", [...profileIds]);
    if (error) throw error;
    for (const p of profiles ?? []) namesById.set(p.id, p.full_name ?? p.email);
  }

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Purchasing
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Supplier bills &amp; payments
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
          Track what the company owes suppliers. Approve bills, then record
          payments against them — paid amounts update the bill automatically.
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

      <section
        aria-label="Payables summary"
        className="grid gap-4 sm:grid-cols-3"
      >
        <SummaryCard
          label="Outstanding to suppliers"
          count={outstanding.length}
          amount={outstanding.reduce((sum, b) => sum + (b.amount - b.amount_paid), 0)}
        />
        <SummaryCard
          label="Overdue bills"
          count={overdue.length}
          amount={overdue.reduce((sum, b) => sum + (b.amount - b.amount_paid), 0)}
          alert={overdue.length > 0}
        />
        <SummaryCard
          label="Awaiting approval"
          count={bills.filter((b) => b.status === "draft" || b.status === "pending_approval").length}
          amount={bills
            .filter((b) => b.status === "draft" || b.status === "pending_approval")
            .reduce((sum, b) => sum + b.amount, 0)}
        />
      </section>

      {manager && (
        <form
          action={createSupplierBill}
          className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5"
        >
          <h2 className="text-base font-semibold">Record a supplier bill</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className={labelClass} htmlFor="bill-supplier">
                Supplier
              </label>
              <select
                id="bill-supplier"
                name="supplier_id"
                required
                className={inputClass}
                defaultValue=""
              >
                <option value="" disabled>
                  Select supplier…
                </option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="bill-ref">
                Supplier invoice no.
              </label>
              <input
                id="bill-ref"
                name="bill_reference"
                required
                maxLength={100}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="bill-request">
                Linked purchase request
              </label>
              <select
                id="bill-request"
                name="purchase_request_id"
                className={inputClass}
                defaultValue=""
              >
                <option value="">None</option>
                {requests.map((r) => (
                  <option key={r.id} value={r.id}>
                    {requestLabels.get(r.id)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="bill-category">
                Category
              </label>
              <input
                id="bill-category"
                name="category"
                maxLength={120}
                className={inputClass}
                placeholder="e.g. Software, Logistics"
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="bill-amount">
                Amount
              </label>
              <input
                id="bill-amount"
                name="amount"
                required
                inputMode="decimal"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="bill-currency">
                Currency
              </label>
              <input
                id="bill-currency"
                name="currency"
                required
                maxLength={3}
                defaultValue="USD"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="bill-issued">
                Issue date
              </label>
              <input
                id="bill-issued"
                name="issue_date"
                type="date"
                required
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="bill-due">
                Due date
              </label>
              <input
                id="bill-due"
                name="due_date"
                type="date"
                required
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label className={labelClass} htmlFor="bill-notes">
              Notes
            </label>
            <textarea
              id="bill-notes"
              name="notes"
              rows={2}
              maxLength={8000}
              className={inputClass}
            />
          </div>
          <button type="submit" className={buttonClass}>
            Record bill
          </button>
        </form>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Bills</h2>
        {bills.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600">
            No supplier bills recorded yet.
          </p>
        ) : (
          <ul className="space-y-3">
            {bills.map((b) => {
              const balance = b.amount - b.amount_paid;
              const billPayments = paymentsByBill.get(b.id) ?? [];
              const payableBill =
                b.status === "approved" || b.status === "partially_paid";
              return (
                <li
                  key={b.id}
                  className="rounded-xl border border-zinc-200 bg-white p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-zinc-900">
                        {supplierNames.get(b.supplier_id) ?? "Supplier"} —{" "}
                        {b.bill_reference}
                      </p>
                      <p className="mt-1 text-sm text-zinc-600">
                        {b.amount.toLocaleString()} {b.currency} · issued{" "}
                        {b.issue_date} · due {b.due_date}
                        {b.purchase_request_id
                          ? ` · ${requestLabels.get(b.purchase_request_id) ?? "linked request"}`
                          : ""}
                        {b.category ? ` · ${b.category}` : ""}
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">
                        Paid {b.amount_paid.toLocaleString()} {b.currency} ·
                        balance {balance.toLocaleString()} {b.currency}
                        {b.approved_by
                          ? ` · Approved by ${namesById.get(b.approved_by) ?? "unknown"}`
                          : ""}
                      </p>
                      {billPayments.length > 0 && (
                        <ul className="mt-2 space-y-0.5 text-xs text-zinc-500">
                          {billPayments.map((p) => (
                            <li key={p.id}>
                              {p.paid_on} · {p.amount.toLocaleString()}{" "}
                              {p.currency} ·{" "}
                              {paymentMethodLabels[p.method]}
                              {p.reference ? ` · ref ${p.reference}` : ""} · by{" "}
                              {namesById.get(p.recorded_by) ?? "unknown"}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={
                          b.due_date < today && payableBill
                            ? "rounded-full bg-red-100 px-2.5 py-1 text-xs font-medium text-red-800"
                            : "rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700"
                        }
                      >
                        {billStatusLabels[b.status]}
                      </span>
                      {manager && b.status === "draft" && (
                        <form action={updateSupplierBillStatus}>
                          <input type="hidden" name="id" value={b.id} />
                          <input
                            type="hidden"
                            name="status"
                            value="pending_approval"
                          />
                          <button type="submit" className={smallButtonClass}>
                            Submit for approval
                          </button>
                        </form>
                      )}
                      {manager && b.status === "pending_approval" && (
                        <form action={updateSupplierBillStatus}>
                          <input type="hidden" name="id" value={b.id} />
                          <input type="hidden" name="status" value="approved" />
                          <button type="submit" className={smallButtonClass}>
                            Approve
                          </button>
                        </form>
                      )}
                      {manager && b.status !== "paid" && b.status !== "void" && (
                        <form action={updateSupplierBillStatus}>
                          <input type="hidden" name="id" value={b.id} />
                          <input type="hidden" name="status" value="void" />
                          <button
                            type="submit"
                            className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                          >
                            Void
                          </button>
                        </form>
                      )}
                    </div>
                  </div>

                  {manager && payableBill && balance > 0 && (
                    <form
                      action={recordSupplierPayment}
                      className="mt-4 flex flex-wrap items-end gap-2 border-t border-zinc-100 pt-3"
                    >
                      <input type="hidden" name="supplier_id" value={b.supplier_id} />
                      <input type="hidden" name="bill_id" value={b.id} />
                      <input type="hidden" name="currency" value={b.currency} />
                      <div>
                        <label className={labelClass} htmlFor={`pay-amount-${b.id}`}>
                          Payment amount
                        </label>
                        <input
                          id={`pay-amount-${b.id}`}
                          name="amount"
                          required
                          inputMode="decimal"
                          defaultValue={balance}
                          className="w-32 rounded-md border border-zinc-300 px-2 py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className={labelClass} htmlFor={`pay-date-${b.id}`}>
                          Paid on
                        </label>
                        <input
                          id={`pay-date-${b.id}`}
                          name="paid_on"
                          type="date"
                          required
                          defaultValue={today}
                          className="rounded-md border border-zinc-300 px-2 py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className={labelClass} htmlFor={`pay-method-${b.id}`}>
                          Method
                        </label>
                        <select
                          id={`pay-method-${b.id}`}
                          name="method"
                          className="rounded-md border border-zinc-300 px-2 py-1 text-xs"
                        >
                          {(
                            Object.keys(paymentMethodLabels) as (keyof typeof paymentMethodLabels)[]
                          ).map((key) => (
                            <option key={key} value={key}>
                              {paymentMethodLabels[key]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className={labelClass} htmlFor={`pay-ref-${b.id}`}>
                          Reference
                        </label>
                        <input
                          id={`pay-ref-${b.id}`}
                          name="reference"
                          maxLength={300}
                          className="w-36 rounded-md border border-zinc-300 px-2 py-1 text-xs"
                        />
                      </div>
                      <button type="submit" className={smallButtonClass}>
                        Record payment
                      </button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {payments.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Recent supplier payments</h2>
          <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
            <table className="min-w-full divide-y divide-zinc-200 text-sm">
              <thead className="bg-zinc-50 text-left text-xs font-medium uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Recorded by</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {payments.slice(0, 25).map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 text-zinc-700">{p.paid_on}</td>
                    <td className="px-4 py-3 text-zinc-900">
                      {supplierNames.get(p.supplier_id) ?? "Supplier"}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-zinc-900">
                      {p.amount.toLocaleString()} {p.currency}
                    </td>
                    <td className="px-4 py-3 text-zinc-700">
                      {paymentMethodLabels[p.method]}
                    </td>
                    <td className="px-4 py-3 text-zinc-500">
                      {p.reference ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-zinc-700">
                      {namesById.get(p.recorded_by) ?? "unknown"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function SummaryCard({
  label,
  count,
  amount,
  alert = false,
}: {
  label: string;
  count: number;
  amount: number;
  alert?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-5 ${
        alert
          ? "border-red-200 bg-red-50"
          : "border-zinc-200 bg-white"
      }`}
    >
      <p className="text-sm font-medium text-slate-600">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-zinc-900">
        {count}
      </p>
      <p className="mt-1 text-sm text-zinc-600">
        {amount.toLocaleString(undefined, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}{" "}
        outstanding
      </p>
    </div>
  );
}
