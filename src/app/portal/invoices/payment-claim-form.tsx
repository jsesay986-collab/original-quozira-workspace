"use client";

import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import { submitInvoicePaymentClaim, type InvoiceClaimActionState } from "./actions";

const initialState: InvoiceClaimActionState = {};

export function InvoiceClaimForm({
  invoiceId,
  balanceDue,
  currency,
}: {
  invoiceId: string;
  balanceDue: number;
  currency: string;
}) {
  const [state, action, pending] = useActionState(submitInvoicePaymentClaim, initialState);
  return (
    <form action={action} aria-busy={pending} className="grid gap-3 border-t border-zinc-100 pt-5 md:grid-cols-2">
      <input name="invoiceId" type="hidden" value={invoiceId} />
      <input name="currency" type="hidden" value={currency} />
      <label className="space-y-1 text-sm">
        <span>Amount paid</span>
        <input
          className="min-h-11 w-full rounded-lg border border-zinc-300 px-3"
          max={balanceDue}
          min="0.01"
          name="amount"
          required
          step="0.01"
          type="number"
        />
      </label>
      <label className="space-y-1 text-sm">
        <span>Payment method</span>
        <select className="min-h-11 w-full rounded-lg border border-zinc-300 px-3" name="paymentMethod" required>
          <option value="bank_transfer">Bank transfer</option>
          <option value="card">Card</option>
          <option value="mobile_money">Mobile money</option>
          <option value="cash">Cash</option>
          <option value="other">Other</option>
        </select>
      </label>
      <label className="space-y-1 text-sm md:col-span-2">
        <span>Transaction/reference number</span>
        <input className="min-h-11 w-full rounded-lg border border-zinc-300 px-3" maxLength={300} name="transactionReference" required />
      </label>
      <label className="space-y-1 text-sm md:col-span-2">
        <span>Note (optional)</span>
        <textarea className="min-h-20 w-full rounded-lg border border-zinc-300 px-3 py-2" maxLength={5000} name="note" />
      </label>
      <div className="md:col-span-2">
        <FormFeedback message={state.message} success={state.success} />
        <button className="mt-2 min-h-11 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white disabled:opacity-60" disabled={pending} type="submit">
          {pending ? "Submitting..." : "Submit payment claim"}
        </button>
      </div>
    </form>
  );
}
