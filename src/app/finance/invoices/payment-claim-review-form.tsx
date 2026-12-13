"use client";

import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import { reviewInvoicePaymentClaim, type InvoiceActionState } from "./actions";

const initialState: InvoiceActionState = {};

export function PaymentClaimReviewForm({
  claimId,
  invoiceNumber,
  clientName,
  amount,
  currency,
  paymentMethod,
  paymentDate,
  transactionReference,
  note,
  attachmentHref,
}: {
  claimId: string;
  invoiceNumber: string;
  clientName: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  paymentDate: string;
  transactionReference: string;
  note: string | null;
  attachmentHref: string | null;
}) {
  const [state, action, pending] = useActionState(reviewInvoicePaymentClaim, initialState);
  return (
    <form action={action} aria-busy={pending} className="grid gap-3 rounded-lg border border-zinc-200 p-4 md:grid-cols-[1fr_auto]">
      <input name="claimId" type="hidden" value={claimId} />
      <div>
        <p className="font-semibold">{clientName} · {invoiceNumber}</p>
        <p className="mt-1 text-sm text-zinc-600">
          {currency} {amount.toFixed(2)} · Paid {paymentDate} · {paymentMethod.replaceAll("_", " ")} · {transactionReference}
        </p>
        {note && <p className="mt-1 text-sm text-zinc-600">Note: {note}</p>}
        {attachmentHref && (
          <p className="mt-1 text-sm">
            <a className="font-medium underline" href={attachmentHref}>
              View payment proof
            </a>
          </p>
        )}
        <label className="mt-3 block space-y-1 text-sm">
          <span>Review note</span>
          <input className="min-h-10 w-full rounded-lg border border-zinc-300 px-3" maxLength={5000} name="reviewNote" />
        </label>
      </div>
      <div className="flex items-end gap-2">
        <button className="min-h-10 rounded-lg bg-emerald-700 px-3 text-sm font-medium text-white disabled:opacity-60" disabled={pending} name="decision" type="submit" value="approved">
          Approve
        </button>
        <button className="min-h-10 rounded-lg border border-red-300 px-3 text-sm font-medium text-red-800 disabled:opacity-60" disabled={pending} name="decision" type="submit" value="rejected">
          Reject
        </button>
      </div>
      <div className="md:col-span-2">
        <FormFeedback message={state.message} success={state.success} />
      </div>
    </form>
  );
}
