"use client";

import { useActionState } from "react";
import {
  requestPasswordReset,
  type ForgotPasswordState,
} from "./actions";
import { FormFeedback } from "@/components/form-feedback";

const initialState: ForgotPasswordState = {};

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(
    requestPasswordReset,
    initialState
  );

  return (
    <form action={action} aria-busy={pending} className="space-y-5" noValidate>
      <div className="space-y-2">
        <label className="block text-sm font-medium" htmlFor="email">
          Email address
        </label>
        <input
          autoComplete="email"
          className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 outline-none transition focus:border-zinc-700 focus:ring-2 focus:ring-zinc-200"
          id="email"
          name="email"
          type="email"
          aria-describedby={state.errors?.email ? "email-error" : undefined}
          aria-invalid={Boolean(state.errors?.email)}
          required
        />
        {state.errors?.email && (
          <p className="text-sm text-red-700" id="email-error">
            {state.errors.email}
          </p>
        )}
      </div>

      <FormFeedback message={state.message} success={state.success} />

      <button
        className="min-h-11 w-full rounded-lg bg-zinc-900 px-4 py-2.5 font-medium text-white transition hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        <span aria-live="polite">
          {pending ? "Sending request..." : "Send reset link"}
        </span>
      </button>
    </form>
  );
}
