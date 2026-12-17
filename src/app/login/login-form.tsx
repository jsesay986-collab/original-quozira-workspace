"use client";

import { useActionState } from "react";
import Link from "next/link";
import { login, type LoginFormState } from "./actions";
import { FormFeedback } from "@/components/form-feedback";

const initialState: LoginFormState = {};

export function LoginForm() {
  const [state, action, pending] = useActionState(login, initialState);

  return (
    <form action={action} aria-busy={pending} className="auth-form" noValidate>
      <div className="space-y-1.5">
        <label className="block text-sm font-medium" htmlFor="email">
          Email address
        </label>
        <input
          autoComplete="username"
          className="auth-input min-h-11 w-full rounded-[var(--brand-radius-sm)] border border-slate-300 bg-white px-3 py-2.5 text-slate-950 outline-none transition focus:border-[var(--brand-blue)] focus:ring-2 focus:ring-blue-100"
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

      <div className="space-y-1.5">
        <label className="block text-sm font-medium" htmlFor="password">
          Password
        </label>
        <input
          autoComplete="current-password"
          className="auth-input min-h-11 w-full rounded-[var(--brand-radius-sm)] border border-slate-300 bg-white px-3 py-2.5 text-slate-950 outline-none transition focus:border-[var(--brand-blue)] focus:ring-2 focus:ring-blue-100"
          id="password"
          name="password"
          type="password"
          aria-describedby={
            state.errors?.password ? "password-error" : undefined
          }
          aria-invalid={Boolean(state.errors?.password)}
          required
        />
        {state.errors?.password && (
          <p className="text-sm text-red-700" id="password-error">
            {state.errors.password}
          </p>
        )}
      </div>

      <FormFeedback message={state.message} />

      <button
        className="auth-submit min-h-11 w-full rounded-[var(--brand-radius-sm)] bg-[var(--brand-blue)] px-4 py-2.5 font-medium text-white transition hover:bg-[var(--brand-blue-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        <span aria-live="polite">
          {pending ? "Signing in..." : "Sign in"}
        </span>
      </button>

      <Link
        className="auth-secondary-link inline-flex min-h-11 w-full items-center justify-center text-center text-sm font-medium text-zinc-700 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
        href="/forgot-password"
      >
        Forgot your password?
      </Link>
    </form>
  );
}
