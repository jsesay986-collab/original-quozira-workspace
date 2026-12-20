"use client";

import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import {
  updateConnectConversation,
  type ConnectActionState,
} from "./actions";

const initialState: ConnectActionState = {};

export function ConnectConversationControls({
  assignedTo,
  conversationId,
  currentProfileId,
  status,
}: {
  assignedTo: string | null;
  conversationId: string;
  currentProfileId: string;
  status: string;
}) {
  const [state, action, pending] = useActionState(
    updateConnectConversation,
    initialState
  );
  const active = status !== "resolved" && status !== "archived";

  return (
    <form
      action={action}
      aria-busy={pending}
      className="flex flex-wrap items-center gap-2"
    >
      <input name="conversationId" type="hidden" value={conversationId} />
      {active && assignedTo !== currentProfileId && (
        <button
          className="min-h-10 rounded-lg border border-[var(--brand-border)] bg-[var(--brand-card)] px-3 text-sm font-medium text-[var(--foreground)] hover:bg-[var(--brand-surface)] disabled:opacity-60"
          disabled={pending}
          name="action"
          type="submit"
          value="assign"
        >
          Take conversation
        </button>
      )}
      {status === "resolved" ? (
        <button
          className="min-h-10 rounded-lg bg-[var(--brand-blue)] px-3 text-sm font-semibold text-white hover:bg-[var(--brand-blue-hover)] disabled:opacity-60"
          disabled={pending}
          name="action"
          type="submit"
          value="reopen"
        >
          Reopen
        </button>
      ) : status !== "archived" ? (
        <button
          className="min-h-10 rounded-lg bg-[var(--brand-blue)] px-3 text-sm font-semibold text-white hover:bg-[var(--brand-blue-hover)] disabled:opacity-60"
          disabled={pending}
          name="action"
          type="submit"
          value="resolve"
        >
          Resolve
        </button>
      ) : null}
      <FormFeedback message={state.message} success={state.success} />
    </form>
  );
}
