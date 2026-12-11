"use client";

import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import {
  ticketPriorities,
  ticketPriorityLabels,
  ticketStatuses,
  ticketStatusLabels,
} from "@/lib/support/tickets";
import {
  addStaffTicketComment,
  type TicketStaffActionState,
  updateTicket,
} from "./actions";

const initialState: TicketStaffActionState = {};

export function TicketTriageForm({
  assignedTo,
  assignmentOptions,
  priority,
  status,
  dueAt,
  ticketId,
}: {
  assignedTo: string | null;
  assignmentOptions?: { id: string; label: string }[];
  priority: (typeof ticketPriorities)[number];
  status: (typeof ticketStatuses)[number];
  dueAt: string | null;
  ticketId: string;
}) {
  const [state, action, pending] = useActionState(updateTicket, initialState);

  return (
    <form
      action={action}
      aria-busy={pending}
      className={`grid gap-3 sm:items-end ${
        assignmentOptions
          ? "sm:grid-cols-[1fr_1fr_1fr_1fr_auto]"
          : "sm:grid-cols-[1fr_1fr_1fr_auto]"
      }`}
    >
      <input name="ticketId" type="hidden" value={ticketId} />
      <div className="space-y-1">
        <label
          className="block text-sm font-medium"
          htmlFor={`ticket-status-${ticketId}`}
        >
          Status
        </label>
        <select
          aria-describedby={
            state.errors?.assignedTo
              ? `ticket-assignee-${ticketId}-error`
              : undefined
          }
          aria-invalid={Boolean(state.errors?.assignedTo)}
          className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          defaultValue={status}
          id={`ticket-status-${ticketId}`}
          name="status"
        >
          {ticketStatuses.map((value) => (
            <option key={value} value={value}>
              {ticketStatusLabels[value]}
            </option>
          ))}
        </select>
        {state.errors?.assignedTo && (
          <p
            className="text-sm text-red-700"
            id={`ticket-assignee-${ticketId}-error`}
          >
            {state.errors.assignedTo}
          </p>
        )}
      </div>
      {assignmentOptions && (
        <div className="space-y-1">
          <label
            className="block text-sm font-medium"
            htmlFor={`ticket-assignee-${ticketId}`}
          >
            Assigned staff
          </label>
          <select
            className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            defaultValue={assignedTo ?? ""}
            id={`ticket-assignee-${ticketId}`}
            name="assignedTo"
          >
            <option value="">Unassigned</option>
            {assignmentOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
            {assignedTo &&
              !assignmentOptions.some((option) => option.id === assignedTo) && (
                <option value={assignedTo}>
                  Current assignee (assignment no longer active)
                </option>
              )}
          </select>
        </div>
      )}
      <div className="space-y-1">
        <label
          className="block text-sm font-medium"
          htmlFor={`ticket-priority-${ticketId}`}
        >
          Priority
        </label>
        <select
          className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          defaultValue={priority}
          id={`ticket-priority-${ticketId}`}
          name="priority"
        >
          {ticketPriorities.map((value) => (
            <option key={value} value={value}>
              {ticketPriorityLabels[value]}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label
          className="block text-sm font-medium"
          htmlFor={`ticket-due-${ticketId}`}
        >
          SLA due date (UTC)
        </label>
        <input
          className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          defaultValue={dueAt?.slice(0, 10) ?? ""}
          id={`ticket-due-${ticketId}`}
          name="dueAt"
          type="date"
        />
      </div>
      <button
        className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Saving..." : "Save ticket"}
      </button>
      <div className="sm:col-span-full">
        <FormFeedback message={state.message} success={state.success} />
      </div>
    </form>
  );
}

export function StaffTicketReplyForm({ ticketId }: { ticketId: string }) {
  const [state, action, pending] = useActionState(
    addStaffTicketComment,
    initialState
  );
  const bodyErrorId = `staff-ticket-reply-${ticketId}-error`;

  return (
    <form action={action} aria-busy={pending} className="space-y-3">
      <input name="ticketId" type="hidden" value={ticketId} />
      <div className="space-y-2">
        <label
          className="block text-sm font-medium"
          htmlFor={`staff-ticket-reply-${ticketId}`}
        >
          Reply to ticket
        </label>
        <textarea
          aria-describedby={state.errors?.body ? bodyErrorId : undefined}
          aria-invalid={Boolean(state.errors?.body)}
          className="min-h-24 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          id={`staff-ticket-reply-${ticketId}`}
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
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm text-zinc-700">
        <input className="size-4" name="isInternal" type="checkbox" />
        Internal note (not visible to the client)
      </label>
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
