"use client";

import Link from "next/link";
import { useActionState } from "react";
import { resetPassword, type ResetPasswordState } from "./actions";
import { FormFeedback } from "@/components/form-feedback";

const initialState: ResetPasswordState = {};

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState(resetPassword, initialState);

  return (
    <form action={action} aria-busy={pending} className="space-y-5" noValidate>
      <div className="space-y-2">
        <label className="block text-sm font-medium" htmlFor="password">
          New password
        </label>
        <input
          autoComplete="new-password"
          className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 outline-none transition focus:border-zinc-700 focus:ring-2 focus:ring-zinc-200"
          id="password"
          name="password"
          type="password"
          aria-describedby={
            state.errors?.password ? "password-error" : "password-help"
          }
          aria-invalid={Boolean(state.errors?.password)}
          required
        />
        <p className="text-sm text-zinc-600" id="password-help">
          Use 12 to 72 characters.
        </p>
        {state.errors?.password && (
          <p className="text-sm text-red-700" id="password-error">
            {state.errors.password}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <label className="block text-sm font-medium" htmlFor="confirmPassword">
          Confirm new password
        </label>
        <input
          autoComplete="new-password"
          className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 outline-none transition focus:border-zinc-700 focus:ring-2 focus:ring-zinc-200"
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          aria-describedby={
            state.errors?.confirmPassword
              ? "confirm-password-error"
              : undefined
          }
          aria-invalid={Boolean(state.errors?.confirmPassword)}
          required
        />
        {state.errors?.confirmPassword && (
          <p className="text-sm text-red-700" id="confirm-password-error">
            {state.errors.confirmPassword}
          </p>
        )}
      </div>

      <FormFeedback message={state.message} />

      <button
        className="min-h-11 w-full rounded-lg bg-zinc-900 px-4 py-2.5 font-medium text-white transition hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        <span aria-live="polite">
          {pending ? "Updating password..." : "Update password"}
        </span>
      </button>

      <Link
        className="inline-flex min-h-11 items-center text-sm font-medium text-zinc-700 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
        href="/login"
      >
        Return to sign in
      </Link>
    </form>
  );
}
