import { io } from "next/cache";
import { notFound } from "next/navigation";
import {
  createSupplier,
  saveSupplierPaymentDetails,
  updateSupplier,
} from "@/app/admin/purchasing/actions";
import { requireStaffProfile } from "@/lib/auth/guards";
import { userHasFinanceAccess } from "@/lib/finance/access";
import { isPurchasingEnabled } from "@/lib/purchasing/availability";
import {
  canManagePurchasing,
  supplierStatusLabels,
} from "@/lib/purchasing/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type SuppliersPageProps = PageProps<"/admin/purchasing/suppliers">;

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:border-zinc-500 focus:outline-none";
const labelClass = "mb-1 block text-xs font-medium text-zinc-600";
const buttonClass =
  "rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50";
const smallButtonClass =
  "rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50";

export default async function SuppliersPage({
  searchParams,
}: SuppliersPageProps) {
  await io();
  const params = await searchParams;
  if (!isPurchasingEnabled()) notFound();

  const profile = await requireStaffProfile();
  const manager = canManagePurchasing(profile.role);
  const financeFull = await userHasFinanceAccess(profile, "full");
  const supabase = await createSupabaseServerClient();

  const [suppliersResult, billsResult, detailsResult] = await Promise.all([
    supabase
      .from("suppliers")
      .select("*")
      .order("name")
      .limit(500),
    supabase
      .from("supplier_bills")
      .select("supplier_id, amount, amount_paid, currency, status")
      .limit(2000),
    financeFull
      ? supabase.from("supplier_payment_details").select("*").limit(500)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (suppliersResult.error) throw suppliersResult.error;
  if (billsResult.error) throw billsResult.error;

  const suppliers = suppliersResult.data;
  const bills = billsResult.data;
  const details = detailsResult.data ?? [];

  const detailsBySupplier = new Map(details.map((d) => [d.supplier_id, d]));

  const outstandingBySupplier = new Map<string, number>();
  for (const bill of bills) {
    if (bill.status === "approved" || bill.status === "partially_paid") {
      const key = `${bill.supplier_id}:${bill.currency}`;
      outstandingBySupplier.set(
        key,
        (outstandingBySupplier.get(key) ?? 0) + (bill.amount - bill.amount_paid)
      );
    }
  }

  const formatMoney = (amount: number, currency: string) =>
    `${amount.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} ${currency}`;

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Purchasing
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Suppliers
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
          The company supplier directory. Bank details are restricted to
          finance users with full access.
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
          action={createSupplier}
          className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5"
        >
          <h2 className="text-base font-semibold">Add a supplier</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className={labelClass} htmlFor="sup-name">
                Supplier name
              </label>
              <input
                id="sup-name"
                name="name"
                required
                maxLength={200}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="sup-contact">
                Contact person
              </label>
              <input
                id="sup-contact"
                name="contact_name"
                maxLength={200}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="sup-email">
                Email
              </label>
              <input
                id="sup-email"
                name="email"
                type="email"
                maxLength={320}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="sup-phone">
                Phone
              </label>
              <input
                id="sup-phone"
                name="phone"
                maxLength={60}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="sup-website">
                Website
              </label>
              <input
                id="sup-website"
                name="website"
                type="url"
                maxLength={500}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="sup-country">
                Country
              </label>
              <input
                id="sup-country"
                name="country"
                maxLength={120}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="sup-currency">
                Currency
              </label>
              <input
                id="sup-currency"
                name="currency"
                required
                maxLength={3}
                defaultValue="USD"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="sup-terms">
                Payment terms
              </label>
              <input
                id="sup-terms"
                name="payment_terms"
                maxLength={500}
                className={inputClass}
                placeholder="e.g. Net 30"
              />
            </div>
          </div>
          <div>
            <label className={labelClass} htmlFor="sup-notes">
              Notes
            </label>
            <textarea
              id="sup-notes"
              name="notes"
              rows={2}
              maxLength={8000}
              className={inputClass}
            />
          </div>
          <button type="submit" className={buttonClass}>
            Add supplier
          </button>
        </form>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Directory</h2>
        {suppliers.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600">
            No suppliers yet.
          </p>
        ) : (
          <ul className="space-y-3">
            {suppliers.map((s) => {
              const currencies = new Set([
                s.currency,
                ...[...outstandingBySupplier.keys()]
                  .filter((k) => k.startsWith(`${s.id}:`))
                  .map((k) => k.split(":")[1]),
              ]);
              return (
                <li
                  key={s.id}
                  className="rounded-xl border border-zinc-200 bg-white p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-zinc-900">
                        {s.name}{" "}
                        <span className="ml-1 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600">
                          {supplierStatusLabels[s.status]}
                        </span>
                      </p>
                      <p className="mt-1 text-sm text-zinc-600">
                        {[s.contact_name, s.email, s.phone, s.country]
                          .filter(Boolean)
                          .join(" · ") || "No contact details"}
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">
                        {s.payment_terms ? `Terms: ${s.payment_terms} · ` : ""}
                        Base currency {s.currency}
                      </p>
                      {[...currencies].map((currency) => {
                        const outstanding =
                          outstandingBySupplier.get(`${s.id}:${currency}`) ?? 0;
                        if (outstanding <= 0) return null;
                        return (
          <p key={currency} className="mt-1 text-xs font-medium text-amber-700">
                            Owes {formatMoney(outstanding, currency)}
                          </p>
                        );
                      })}
                    </div>
                  </div>

                  {financeFull && (
                    <form
                      action={saveSupplierPaymentDetails}
                      className="mt-4 grid gap-2 border-t border-zinc-100 pt-3 sm:grid-cols-3 lg:grid-cols-6"
                    >
                      <input type="hidden" name="supplier_id" value={s.id} />
                      <input
                        name="bank_name"
                        placeholder="Bank name"
                        maxLength={200}
                        defaultValue={detailsBySupplier.get(s.id)?.bank_name ?? ""}
                        className="rounded-md border border-zinc-300 px-2 py-1 text-xs"
                      />
                      <input
                        name="account_name"
                        placeholder="Account name"
                        maxLength={200}
                        defaultValue={
                          detailsBySupplier.get(s.id)?.account_name ?? ""
                        }
                        className="rounded-md border border-zinc-300 px-2 py-1 text-xs"
                      />
                      <input
                        name="account_number"
                        placeholder="Account number"
                        maxLength={100}
                        defaultValue={
                          detailsBySupplier.get(s.id)?.account_number ?? ""
                        }
                        className="rounded-md border border-zinc-300 px-2 py-1 text-xs"
                      />
                      <input
                        name="iban"
                        placeholder="IBAN"
                        maxLength={100}
                        defaultValue={detailsBySupplier.get(s.id)?.iban ?? ""}
                        className="rounded-md border border-zinc-300 px-2 py-1 text-xs"
                      />
                      <input
                        name="swift_bic"
                        placeholder="SWIFT/BIC"
                        maxLength={20}
                        defaultValue={
                          detailsBySupplier.get(s.id)?.swift_bic ?? ""
                        }
                        className="rounded-md border border-zinc-300 px-2 py-1 text-xs"
                      />
                      <button type="submit" className={smallButtonClass}>
                        {detailsBySupplier.has(s.id)
                          ? "Update bank details"
                          : "Save bank details"}
                      </button>
                    </form>
                  )}

                  {manager && (
                    <form
                      action={updateSupplier}
                      className="mt-4 flex flex-wrap items-end gap-2 border-t border-zinc-100 pt-3"
                    >
                      <input type="hidden" name="id" value={s.id} />
                      <input type="hidden" name="name" value={s.name} />
                      <input
                        name="contact_name"
                        placeholder="Contact"
                        maxLength={200}
                        defaultValue={s.contact_name ?? ""}
                        className="w-40 rounded-md border border-zinc-300 px-2 py-1 text-xs"
                      />
                      <input
                        name="email"
                        type="email"
                        placeholder="Email"
                        maxLength={320}
                        defaultValue={s.email ?? ""}
                        className="w-48 rounded-md border border-zinc-300 px-2 py-1 text-xs"
                      />
                      <input
                        name="phone"
                        placeholder="Phone"
                        maxLength={60}
                        defaultValue={s.phone ?? ""}
                        className="w-36 rounded-md border border-zinc-300 px-2 py-1 text-xs"
                      />
                      <input
                        name="country"
                        placeholder="Country"
                        maxLength={120}
                        defaultValue={s.country ?? ""}
                        className="w-32 rounded-md border border-zinc-300 px-2 py-1 text-xs"
                      />
                      <input
                        name="currency"
                        placeholder="CCY"
                        maxLength={3}
                        defaultValue={s.currency}
                        className="w-20 rounded-md border border-zinc-300 px-2 py-1 text-xs"
                      />
                      <input
                        name="payment_terms"
                        placeholder="Terms"
                        maxLength={500}
                        defaultValue={s.payment_terms ?? ""}
                        className="w-32 rounded-md border border-zinc-300 px-2 py-1 text-xs"
                      />
                      <input type="hidden" name="website" value={s.website ?? ""} />
                      <input type="hidden" name="notes" value={s.notes ?? ""} />
                      <select
                        name="status"
                        defaultValue={s.status}
                        className="rounded-md border border-zinc-300 px-2 py-1 text-xs"
                      >
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                      </select>
                      <button type="submit" className={smallButtonClass}>
                        Save
                      </button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
