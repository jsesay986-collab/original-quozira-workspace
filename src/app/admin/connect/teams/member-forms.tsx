"use client";

import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import {
  addConnectWorkspaceAgent,
  removeConnectWorkspaceAgent,
  type ConnectTeamsActionState,
} from "./actions";

const initialState: ConnectTeamsActionState = {};

type StaffOption = {
  id: string;
  name: string;
};

export function AddWorkspaceAgentForm({
  workspaceId,
  staff,
}: {
  workspaceId: string;
  staff: StaffOption[];
}) {
  const [state, action, pending] = useActionState(
    addConnectWorkspaceAgent,
    initialState
  );

  return (
    <form action={action} aria-busy={pending} className="space-y-3">
      <input name="workspaceId" type="hidden" value={workspaceId} />
      <label className="block space-y-2 text-sm font-medium">
        Add an active manager or employee
        <select
          className="min-h-11 w-full rounded-lg border border-[var(--brand-border)] bg-[var(--brand-card)] px-3 py-2 text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-navy)] disabled:opacity-60"
          defaultValue=""
          disabled={pending || staff.length === 0}
          name="profileId"
          required
        >
          <option disabled value="">
            {staff.length === 0 ? "No eligible staff available" : "Choose staff"}
          </option>
          {staff.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FormFeedback message={state.message} success={state.success} />
        <button
          className="min-h-10 rounded-lg bg-[var(--brand-blue)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-blue-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] disabled:cursor-not-allowed disabled:opacity-60"
          disabled={pending || staff.length === 0}
          type="submit"
        >
          {pending ? "Adding..." : "Add agent"}
        </button>
      </div>
    </form>
  );
}

export function RemoveWorkspaceAgentForm({
  workspaceId,
  memberId,
}: {
  workspaceId: string;
  memberId: string;
}) {
  const [state, action, pending] = useActionState(
    removeConnectWorkspaceAgent,
    initialState
  );

  return (
    <form action={action} aria-busy={pending} className="flex flex-wrap items-center gap-2">
      <input name="workspaceId" type="hidden" value={workspaceId} />
      <input name="memberId" type="hidden" value={memberId} />
      <FormFeedback message={state.message} success={state.success} />
      <button
        className="min-h-9 rounded-lg border border-[var(--brand-border)] px-3 text-xs font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--brand-surface)] disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Removing..." : "Remove access"}
      </button>
    </form>
  );
}
