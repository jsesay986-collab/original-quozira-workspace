"use client";

import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import {
  replyToWebsiteChat,
  type StaffChatActionState,
} from "./actions";

const initialState: StaffChatActionState = {};

export function StaffChatReplyForm({
  conversationId,
}: {
  conversationId: string;
}) {
  const [state, action, pending] = useActionState(
    replyToWebsiteChat,
    initialState
  );

  return (
    <form action={action} aria-busy={pending} className="space-y-3">
      <input name="conversationId" type="hidden" value={conversationId} />
      <label
        className="block text-sm font-medium"
        htmlFor={`staff-chat-reply-${conversationId}`}
      >
        Reply to client
      </label>
      <textarea
        className="min-h-24 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:bg-zinc-100"
        disabled={pending}
        id={`staff-chat-reply-${conversationId}`}
        maxLength={4000}
        name="content"
        placeholder="Write a reply..."
        required
        rows={3}
      />
      <FormFeedback message={state.message} success={state.success} />
      <button
        className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Sending..." : "Send reply"}
      </button>
    </form>
  );
}
