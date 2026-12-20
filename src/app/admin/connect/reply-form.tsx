"use client";

import { useActionState, useCallback, useEffect, useRef } from "react";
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
  const idleTimer = useRef<number | null>(null);
  const lastTypingSent = useRef(0);
  const isTyping = useRef(false);

  const sendTypingStatus = useCallback(
    async (typing: boolean) => {
      try {
        const response = await fetch(
          `/api/connect/conversations/${encodeURIComponent(conversationId)}/typing`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ typing }),
            keepalive: !typing,
          }
        );
        if (!response.ok) {
          console.error("[connect] Typing status request failed", {
            status: response.status,
          });
        }
      } catch (error) {
        console.error("[connect] Typing status could not be updated", error);
      }
    },
    [conversationId]
  );

  useEffect(
    () => () => {
      if (idleTimer.current !== null) {
        window.clearTimeout(idleTimer.current);
      }
      if (isTyping.current) {
        void sendTypingStatus(false);
      }
    },
    [sendTypingStatus]
  );

  function handleTyping() {
    const now = Date.now();
    if (!isTyping.current || now - lastTypingSent.current >= 2_000) {
      isTyping.current = true;
      lastTypingSent.current = now;
      void sendTypingStatus(true);
    }
    if (idleTimer.current !== null) {
      window.clearTimeout(idleTimer.current);
    }
    idleTimer.current = window.setTimeout(() => {
      isTyping.current = false;
      void sendTypingStatus(false);
    }, 1_200);
  }

  function stopTyping() {
    if (idleTimer.current !== null) {
      window.clearTimeout(idleTimer.current);
      idleTimer.current = null;
    }
    if (isTyping.current) {
      isTyping.current = false;
      void sendTypingStatus(false);
    }
  }

  return (
    <form
      action={action}
      aria-busy={pending}
      className="space-y-3"
      onSubmit={stopTyping}
    >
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
        onBlur={stopTyping}
        onChange={handleTyping}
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
