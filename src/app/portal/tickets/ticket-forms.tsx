"use client";

import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import {
  createTicket,
  replyToTicket,
  type TicketActionState,
} from "./actions";
import {
  ticketCategories,
  ticketCategoryLabels,
} from "@/lib/support/tickets";

const initialState: TicketActionState = {};

export function CreateTicketForm() {
  const [state, action, pending] = useActionState(createTicket, initialState);

  return (
    <form action={action} aria-busy={pending} className="space-y-5">
      <div className="space-y-2">
        <label className="block text-sm font-medium" htmlFor="ticket-subject">
          Subject
        </label>
        <input
          aria-invalid={Boolean(state.errors?.subject)}
          className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          id="ticket-subject"
          maxLength={200}
          name="subject"
          required
        />
        {state.errors?.subject && (
          <p className="text-sm text-red-700">{state.errors.subject}</p>
        )}
      </div>

      <div className="space-y-2">
        <label className="block text-sm font-medium" htmlFor="ticket-category">
          Category
        </label>
        <select
          aria-invalid={Boolean(state.errors?.category)}
          className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          defaultValue="technical"
          id="ticket-category"
          name="category"
          required
        >
          {ticketCategories.map((category) => (
            <option key={category} value={category}>
              {ticketCategoryLabels[category]}
            </option>
          ))}
        </select>
        {state.errors?.category && (
          <p className="text-sm text-red-700">{state.errors.category}</p>
        )}
      </div>

      <div className="space-y-2">
        <label
          className="block text-sm font-medium"
          htmlFor="ticket-description"
        >
          Describe the issue
        </label>
        <textarea
          aria-describedby="ticket-description-hint"
          aria-invalid={Boolean(state.errors?.description)}
          className="min-h-32 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          id="ticket-description"
          maxLength={8000}
          name="description"
          required
          rows={4}
        />
        <p className="text-xs text-zinc-500" id="ticket-description-hint">
          Do not include passwords, payment information, or other confidential
          account credentials.
        </p>
        {state.errors?.description && (
          <p className="text-sm text-red-700">{state.errors.description}</p>
        )}
      </div>

      <FormFeedback message={state.message} success={state.success} />
      <button
        className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        <span aria-live="polite">
          {pending ? "Submitting ticket..." : "Submit ticket"}
        </span>
      </button>
    </form>
  );
}

export function ClientTicketReplyForm({ ticketId }: { ticketId: string }) {
  const [state, action, pending] = useActionState(replyToTicket, initialState);
  const bodyErrorId = `ticket-reply-${ticketId}-error`;

  return (
    <form action={action} aria-busy={pending} className="space-y-3">
      <input name="ticketId" type="hidden" value={ticketId} />
      <label
        className="block text-sm font-medium"
        htmlFor={`ticket-reply-${ticketId}`}
      >
        Add a reply
      </label>
      <textarea
        aria-describedby={state.errors?.body ? bodyErrorId : undefined}
        aria-invalid={Boolean(state.errors?.body)}
        className="min-h-24 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
        id={`ticket-reply-${ticketId}`}
        maxLength={8000}
        name="body"
        required
        rows={3}
      />
      {state.errors?.body && (
        <p className="text-sm text-red-700" id={bodyErrorId}>
          {state.errors.body}
        </p>
      )}
      <FormFeedback message={state.message} success={state.success} />
      <button
        className="min-h-11 rounded-lg border border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        <span aria-live="polite">
          {pending ? "Sending reply..." : "Send reply"}
        </span>
      </button>
    </form>
  );
}
