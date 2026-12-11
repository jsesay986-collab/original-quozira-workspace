"use client";

import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import {
  provisionAccountant,
  type AccountantInvitationState,
} from "./actions";

const initialState: AccountantInvitationState = {};

export function AccountantInviteForm() {
  const [state, action, pending] = useActionState(
    provisionAccountant,
    initialState
  );

  return (
    <form action={action} aria-busy={pending} className="space-y-4">
      <div className="space-y-2">
        <label className="block text-sm font-medium" htmlFor="accountant-email">
          Accountant email address
        </label>
        <input
          aria-describedby={
            state.errors?.email ? "accountant-email-error" : "accountant-email-help"
          }
          aria-invalid={Boolean(state.errors?.email)}
          autoComplete="email"
          className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 outline-none focus:border-zinc-700 focus:ring-2 focus:ring-zinc-200"
          id="accountant-email"
          maxLength={254}
          name="email"
          required
          type="email"
        />
        {state.errors?.email ? (
          <p className="text-sm text-red-700" id="accountant-email-error">
            {state.errors.email}
          </p>
        ) : (
          <p className="text-sm text-zinc-600" id="accountant-email-help">
            An existing Supabase Auth account is reused. A new account is
            created only if this email is not already registered.
          </p>
        )}
      </div>

      <FormFeedback message={state.message} success={state.success} />

      <button
        className="inline-flex min-h-11 items-center rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        <span aria-live="polite">
          {pending ? "Preparing accountant access..." : "Invite accountant"}
        </span>
      </button>
    </form>
  );
}
