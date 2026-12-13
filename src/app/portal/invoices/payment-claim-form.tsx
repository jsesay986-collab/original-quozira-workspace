export function InvoiceClaimForm({
  invoiceId,
  balanceDue,
  currency,
  allowProofUpload,
}: {
  invoiceId: string;
  balanceDue: number;
  currency: string;
  allowProofUpload: boolean;
}) {
  return (
    <form
      action={`/api/portal/invoices/${invoiceId}/payment-claims`}
      className="grid gap-3 border-t border-zinc-100 pt-5 md:grid-cols-2"
      encType="multipart/form-data"
      method="post"
    >
      <label className="space-y-1 text-sm">
        <span>Amount paid ({currency})</span>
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
        <select
          className="min-h-11 w-full rounded-lg border border-zinc-300 px-3"
          name="paymentMethod"
          required
        >
          <option value="bank_transfer">Bank transfer</option>
          <option value="card">Card</option>
          <option value="mobile_money">Mobile money</option>
          <option value="cash">Cash</option>
          <option value="other">Other</option>
        </select>
      </label>
      <label className="space-y-1 text-sm">
        <span>Payment date</span>
        <input
          className="min-h-11 w-full rounded-lg border border-zinc-300 px-3"
          max={new Date().toISOString().slice(0, 10)}
          name="paymentDate"
          required
          type="date"
        />
      </label>
      <label className="space-y-1 text-sm md:col-span-2">
        <span>Transaction/reference number</span>
        <input
          className="min-h-11 w-full rounded-lg border border-zinc-300 px-3"
          maxLength={300}
          name="transactionReference"
          required
        />
      </label>
      {allowProofUpload && (
        <label className="space-y-1 text-sm md:col-span-2">
          <span>Receipt or payment proof (optional)</span>
          <input
            accept="application/pdf,image/jpeg,image/png"
            className="block min-h-11 w-full rounded-lg border border-zinc-300 px-3 py-2"
            name="receipt"
            type="file"
          />
          <span className="block text-xs text-zinc-500">
            PDF, JPG or PNG up to 4 MB.
          </span>
        </label>
      )}
      <label className="space-y-1 text-sm md:col-span-2">
        <span>Note (optional)</span>
        <textarea
          className="min-h-20 w-full rounded-lg border border-zinc-300 px-3 py-2"
          maxLength={5000}
          name="note"
        />
      </label>
      <div className="md:col-span-2">
        <button
          className="mt-2 min-h-11 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white"
          type="submit"
        >
          Submit payment for approval
        </button>
      </div>
    </form>
  );
}
