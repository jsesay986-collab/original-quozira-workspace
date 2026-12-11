"use client";

import { useActionState } from "react";
import {
  verifyTotpChallenge,
  type MfaVerificationState,
} from "../actions";

type AuthenticatorOption = {
  id: string;
  name: string;
};

const initialState: MfaVerificationState = {};

export function MfaVerifyForm({
  factors,
}: {
  factors: AuthenticatorOption[];
}) {
  const [state, action, pending] = useActionState(
    verifyTotpChallenge,
    initialState
  );

  return (
    <form action={action} className="space-y-5" noValidate>
      {factors.length > 1 && (
        <div className="space-y-2">
          <label className="block text-sm font-medium" htmlFor="factorId">
            Authenticator
          </label>
          <select
            className="min-h-11 w-full rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] bg-white px-3 py-2.5 text-slate-950 outline-none focus-visible:border-[var(--brand-blue)] focus-visible:ring-2 focus-visible:ring-blue-100"
            id="factorId"
            name="factorId"
          >
            {factors.map((factor) => (
              <option key={factor.id} value={factor.id}>
                {factor.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {factors.length === 1 && (
        <input name="factorId" type="hidden" value={factors[0].id} />
      )}

      <div className="space-y-2">
        <label className="block text-sm font-medium" htmlFor="mfa-code">
          6-digit authenticator code
        </label>
        <input
          autoComplete="one-time-code"
          className="min-h-11 w-full max-w-xs rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] bg-white px-3 py-2.5 text-slate-950 outline-none focus-visible:border-[var(--brand-blue)] focus-visible:ring-2 focus-visible:ring-blue-100"
          id="mfa-code"
          inputMode="numeric"
          maxLength={6}
          name="code"
          pattern="[0-9]{6}"
          required
        />
      </div>

      {state.message && (
        <p className="text-sm text-red-700" role="alert">
          {state.message}
        </p>
      )}

      <button
        className="min-h-11 rounded-[var(--brand-radius-sm)] bg-[var(--brand-blue)] px-4 py-2.5 font-medium text-white shadow-sm transition hover:bg-[var(--brand-blue-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none"
        disabled={pending}
        type="submit"
      >
        {pending ? "Verifying..." : "Verify and continue"}
      </button>
    </form>
  );
}
