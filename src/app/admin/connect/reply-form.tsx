"use client";

import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import {
  sendConnectMessage,
  type ConnectActionState,
} from "./actions";

const initialState: ConnectActionState = {};

export function ConnectReplyForm({
  conversationId,
}: {
  conversationId: string;
}) {
  const [state, action, pending] = useActionState(
    sendConnectMessage,
    initialState
  );

  return (
    <form action={action} aria-busy={pending} className="space-y-3">
      <input name="conversationId" type="hidden" value={conversationId} />
      <label
        className="block text-sm font-medium"
        htmlFor={`connect-reply-${conversationId}`}
      >
        Reply to visitor
      </label>
      <textarea
        className="min-h-24 w-full rounded-lg border border-[var(--brand-border)] bg-[var(--brand-card)] px-3 py-2.5 text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-navy)] disabled:opacity-60"
        disabled={pending}
        id={`connect-reply-${conversationId}`}
        maxLength={4000}
        name="content"
        placeholder="Write a reply..."
        required
        rows={3}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FormFeedback message={state.message} success={state.success} />
        <button
          className="min-h-11 rounded-lg bg-[var(--brand-blue)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-blue-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] disabled:cursor-not-allowed disabled:opacity-60"
          disabled={pending}
          type="submit"
        >
          {pending ? "Sending..." : "Send reply"}
        </button>
      </div>
    </form>
  );
}
