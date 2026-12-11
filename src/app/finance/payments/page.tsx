import { io } from "next/cache";
import {
  createPayment,
  restorePayment,
  softDeletePayment,
  updatePayment,
  voidPayment,
} from "@/app/finance/actions";
import { requireFinanceAccess, userHasFinanceAccess } from "@/lib/finance/access";
import { isFinanceSoftDeleteEnabled } from "@/lib/finance/availability";
import { getFinanceClients, getPayments, type Payment } from "@/lib/finance/data";

type PaymentsPageProps = PageProps<"/finance/payments">;

export default async function PaymentsPage({
  searchParams,
}: PaymentsPageProps) {
  const params = await searchParams;
  const { profile, supabase } = await requireFinanceAccess("view");
  const softDeleteEnabled = isFinanceSoftDeleteEnabled();
  const [payments, clients, canEdit] = await Promise.all([
    getPayments(supabase),
    getFinanceClients(supabase),
    userHasFinanceAccess(profile, "full"),
  ]);
  const includeHistory =
    params.include_voided_deleted === "on";
  const visiblePayments = payments.filter((payment) => {
    if (includeHistory) return true;
    return payment.status === "active" &&
      (!softDeleteEnabled || payment.deleted_at === null);
  });
  const isSuperAdmin = profile.role === "super_admin";
  const clientNames = new Map(
    clients.map((client) => [client.client_id, client.company_name])
  );

  return (
    <div className="space-y-8">
      <PageHeading
        title="Payments received"
        description="Record and review client payments. Corrections are made by voiding with a reason; records are never deleted."
      />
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

      {canEdit && (
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold">Record a payment</h2>
          <form action={createPayment} className="mt-4 grid gap-4 md:grid-cols-2">
            <PaymentFields clients={clients} />
            <div className="md:col-span-2">
              <button className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-700">
                Save payment
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Payment history</h2>
          <form action="/finance/payments" method="get">
            <label className="flex items-center gap-2 text-sm">
              <input
                defaultChecked={includeHistory}
                name="include_voided_deleted"
                type="checkbox"
                value="on"
              />
              {softDeleteEnabled ? "Include voided/deleted" : "Include voided"}
            </label>
            {params.message && (
              <input name="message" type="hidden" value={params.message} />
            )}
          </form>
        </div>
        {visiblePayments.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600">
            No payment records yet.
          </p>
        ) : (
          <div className="space-y-3">
            {visiblePayments.map((payment) => (
              <article
                className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm"
                key={payment.id}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="font-semibold">
                      {clientNames.get(payment.client_id) ?? "Client unavailable"}
                    </p>
                    <p className="mt-1 text-sm text-zinc-600">
                      {payment.received_on} · {payment.method.replaceAll("_", " ")}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="font-semibold tabular-nums">
                      {payment.amount.toFixed(2)} {payment.currency}
                    </p>
                    <StatusLabel status={payment.status} />
                  </div>
                </div>
                {payment.status === "void" && (
                  <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
                    Voided: {payment.void_reason}
                  </p>
                )}
                {softDeleteEnabled && payment.deleted_at !== null && (
                  <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-950">
                    Deleted: {payment.deletion_reason}
                  </p>
                )}
                {softDeleteEnabled && isSuperAdmin && payment.deleted_at !== null && (
                  <form action={restorePayment} className="mt-4 border-t border-zinc-100 pt-4">
                    <input name="id" type="hidden" value={payment.id} />
                    <button
                      className="min-h-10 rounded-lg border border-zinc-300 px-4 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
                      type="submit"
                    >
                      Restore payment
                    </button>
                  </form>
                )}
                {softDeleteEnabled && isSuperAdmin && payment.deleted_at === null && (
                  <details className="mt-4 border-t border-zinc-100 pt-4">
                    <summary className="cursor-pointer text-sm font-medium text-red-800 underline">
                      Delete payment
                    </summary>
                    <form action={softDeletePayment} className="mt-3 flex flex-wrap items-end gap-3">
                      <input name="id" type="hidden" value={payment.id} />
                      <label className="min-w-64 flex-1 space-y-2 text-sm font-medium">
                        Required deletion reason
                        <input
                          className="w-full rounded-lg border border-zinc-300 px-3 py-2"
                          maxLength={2000}
                          name="reason"
                          required
                        />
                      </label>
                      <button
                        className="min-h-10 rounded-lg bg-red-800 px-4 text-sm font-medium text-white hover:bg-red-700"
                        type="submit"
                      >
                        Soft delete payment
                      </button>
                    </form>
                  </details>
                )}
                {softDeleteEnabled && isSuperAdmin && payment.deleted_at === null && payment.status === "void" && (
                  <form action={restorePayment} className="mt-3">
                    <input name="id" type="hidden" value={payment.id} />
                    <button
                      className="min-h-10 rounded-lg border border-zinc-300 px-4 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
                      type="submit"
                    >
                      Restore voided payment
                    </button>
                  </form>
                )}
                {canEdit &&
                  payment.status === "active" &&
                  (!softDeleteEnabled || payment.deleted_at === null) && (
                  <div className="mt-4 flex flex-wrap gap-4 border-t border-zinc-100 pt-4">
                    <details>
                      <summary className="cursor-pointer text-sm font-medium underline">
                        Edit payment
                      </summary>
                      <form action={updatePayment} className="mt-4 grid gap-4 md:grid-cols-2">
                        <input name="id" type="hidden" value={payment.id} />
                        <PaymentFields clients={clients} payment={payment} />
                        <div className="md:col-span-2">
                          <button className="min-h-10 rounded-lg border border-zinc-300 px-4 text-sm font-medium hover:bg-zinc-50">
                            Save changes
                          </button>
                        </div>
                      </form>
                    </details>
                    <details>
                      <summary className="cursor-pointer text-sm font-medium text-red-800 underline">
                        Void payment
                      </summary>
                      <form action={voidPayment} className="mt-3 flex flex-wrap items-end gap-3">
                        <input name="id" type="hidden" value={payment.id} />
                        <label className="min-w-64 flex-1 space-y-2 text-sm font-medium">
                          Reason
                          <input
                            className="w-full rounded-lg border border-zinc-300 px-3 py-2"
                            maxLength={2000}
                            name="reason"
                            required
                          />
                        </label>
                        <button className="min-h-10 rounded-lg bg-red-800 px-4 text-sm font-medium text-white hover:bg-red-700">
                          Void and retain history
                        </button>
                      </form>
                    </details>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function PageHeading({
  description,
  title,
}: {
  description: string;
  title: string;
}) {
  return (
    <header>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
        Finance
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
        {description}
      </p>
    </header>
  );
}

async function PaymentFields({
  clients,
  payment,
}: {
  clients: Array<{ client_id: string; company_name: string }>;
  payment?: Payment;
}) {
  await io();
  return (
    <>
      <label className="space-y-2 text-sm font-medium">
        Date received
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2"
          defaultValue={payment?.received_on ?? new Date().toISOString().slice(0, 10)}
          name="received_on"
          required
          type="date"
        />
      </label>
      <label className="space-y-2 text-sm font-medium">
        Client
        <select
          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2"
          defaultValue={payment?.client_id ?? ""}
          name="client_id"
          required
        >
          <option disabled value="">Choose a client</option>
          {clients.map((client) => (
            <option key={client.client_id} value={client.client_id}>
              {client.company_name}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-2 text-sm font-medium">
        Amount
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2"
          defaultValue={payment?.amount.toFixed(2) ?? ""}
          max="9999999999.99"
          min="0.01"
          name="amount"
          required
          step="0.01"
          type="number"
        />
      </label>
      <label className="space-y-2 text-sm font-medium">
        Currency
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2 uppercase"
          defaultValue={payment?.currency ?? "USD"}
          maxLength={3}
          name="currency"
          pattern="[A-Za-z]{3}"
          required
        />
      </label>
      <label className="space-y-2 text-sm font-medium">
        Method
        <select
          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2"
          defaultValue={payment?.method ?? "bank_transfer"}
          name="method"
          required
        >
          <option value="bank_transfer">Bank transfer</option>
          <option value="card">Card</option>
          <option value="mobile_money">Mobile money</option>
          <option value="cash">Cash</option>
          <option value="other">Other</option>
        </select>
      </label>
      <label className="space-y-2 text-sm font-medium">
        Reference
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2"
          defaultValue={payment?.reference ?? ""}
          maxLength={300}
          name="reference"
        />
      </label>
      <label className="space-y-2 text-sm font-medium">
        Invoice reference (optional)
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2"
          defaultValue={payment?.invoice_reference ?? ""}
          maxLength={200}
          name="invoice_reference"
        />
      </label>
      <label className="space-y-2 text-sm font-medium md:col-span-2">
        Note
        <textarea
          className="min-h-20 w-full rounded-lg border border-zinc-300 px-3 py-2"
          defaultValue={payment?.note ?? ""}
          maxLength={5000}
          name="note"
          rows={2}
        />
      </label>
    </>
  );
}

function StatusLabel({ status }: { status: Payment["status"] }) {
  return (
    <span
      className={
        status === "active"
          ? "mt-1 inline-block rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800"
          : "mt-1 inline-block rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700"
      }
    >
      {status}
    </span>
  );
}
