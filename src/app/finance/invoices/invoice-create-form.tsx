"use client";

import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import { DocumentLineEditor } from "@/components/finance/document-line-editor";
import { createInvoice, type InvoiceActionState } from "./actions";

const initialState: InvoiceActionState = {};

export function InvoiceCreateForm({
  clients,
  quotations,
}: {
  clients: { id: string; name: string }[];
  quotations: { id: string; number: string }[];
}) {
  const [state, action, pending] = useActionState(createInvoice, initialState);
  return (
    <form action={action} aria-busy={pending} className="space-y-5 rounded-[var(--brand-radius-lg)] border border-[var(--brand-border)] bg-white p-5 shadow-[var(--brand-shadow-card)]">
      <h2 className="text-lg font-semibold">Create invoice</h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <label className="space-y-1 text-sm">
          <span>Client</span>
          <select className="min-h-11 w-full rounded-lg border border-zinc-300 px-3" name="clientId" required>
            <option value="">Choose client</option>
            {clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span>Linked quotation</span>
          <select className="min-h-11 w-full rounded-lg border border-zinc-300 px-3" name="quotationId" defaultValue="">
            <option value="">None</option>
            {quotations.map((quotation) => <option key={quotation.id} value={quotation.id}>{quotation.number}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span>Issue date</span>
          <input className="min-h-11 w-full rounded-lg border border-zinc-300 px-3" name="issueDate" type="date" required />
        </label>
        <label className="space-y-1 text-sm">
          <span>Due date</span>
          <input className="min-h-11 w-full rounded-lg border border-zinc-300 px-3" name="dueDate" type="date" required />
        </label>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span>Tax percent</span>
          <input className="min-h-11 w-full rounded-lg border border-zinc-300 px-3" defaultValue="0" max="100" min="0" name="taxPercent" step="0.01" type="number" />
        </label>
        <label className="space-y-1 text-sm">
          <span>Number prefix (optional)</span>
          <input className="min-h-11 w-full rounded-lg border border-zinc-300 px-3" maxLength={20} name="numberPrefix" placeholder="INV" />
        </label>
      </div>
      <DocumentLineEditor />
      <label className="block space-y-1 text-sm">
        <span>Notes</span>
        <textarea className="min-h-24 w-full rounded-lg border border-zinc-300 px-3 py-2" maxLength={8000} name="notes" />
      </label>
      <FormFeedback message={state.message} success={state.success} />
      <button className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60" disabled={pending} type="submit">
        {pending ? "Creating..." : "Create invoice"}
      </button>
    </form>
  );
}
