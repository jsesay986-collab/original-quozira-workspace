"use client";

import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import {
  resendAccountantInvitation,
  type AccountantInvitationState,
} from "./actions";

const initialState: AccountantInvitationState = {};

export function AccountantResendForm({ profileId }: { profileId: string }) {
  const [state, action, pending] = useActionState(
    resendAccountantInvitation,
    initialState
  );

  return (
    <form action={action} aria-busy={pending} className="space-y-2">
      <input name="profileId" type="hidden" value={profileId} />
      <FormFeedback message={state.message} success={state.success} />
      <button
        className="inline-flex min-h-10 items-center rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-800 transition hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        <span aria-live="polite">
          {pending ? "Sending link..." : "Resend invitation link"}
        </span>
      </button>
    </form>
  );
}
