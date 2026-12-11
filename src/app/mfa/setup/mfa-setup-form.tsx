"use client";

import { useActionState } from "react";
import {
  beginTotpEnrollment,
  verifyTotpEnrollment,
  type MfaSetupState,
  type MfaVerificationState,
} from "../actions";

const initialSetupState: MfaSetupState = {};
const initialVerificationState: MfaVerificationState = {};

export function MfaSetupForm() {
  const [setupState, setupAction, setupPending] = useActionState(
    beginTotpEnrollment,
    initialSetupState
  );
  const [verificationState, verificationAction, verificationPending] =
    useActionState(verifyTotpEnrollment, initialVerificationState);

  return (
    <div className="space-y-6">
      <form action={setupAction} className="space-y-4">
        {setupState.enrollment ? (
          <div className="space-y-4 rounded-[var(--brand-radius-md)] border border-[var(--brand-border)] bg-slate-50 p-4">
            <p className="text-sm font-medium text-zinc-900">
              Scan this code with an authenticator app, or enter the key
              manually
            </p>
            <div className="grid gap-4 sm:grid-cols-[12rem_minmax(0,1fr)] sm:items-start">
              {/* eslint-disable-next-line @next/next/no-img-element -- Supabase supplies an SVG data URI, which should be rendered without Next image optimization. */}
              <img
                alt="Quozira Workspace authenticator setup QR code"
                className="h-48 w-48 rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] bg-white p-2"
                height={192}
                src={setupState.enrollment.qrCode}
                width={192}
              />
              <div className="space-y-2">
                <p className="text-sm font-medium text-zinc-900">
                  Manual setup key
                </p>
                <code className="block break-all rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] bg-white p-3 text-sm text-slate-800">
                  {setupState.enrollment.secret}
                </code>
                <p className="text-xs leading-5 text-zinc-600">
                  Keep this key private. It grants access to the authenticator
                  factor.
                </p>
              </div>
            </div>
            <input
              name="factorId"
              type="hidden"
              value={setupState.enrollment.factorId}
            />
          </div>
        ) : (
          <p className="text-sm leading-6 text-zinc-600">
            This step replaces any unfinished authenticator setup for this
            account. Verified authenticators are not removed.
          </p>
        )}

        {setupState.message && (
          <p className="text-sm text-red-700" role="alert">
            {setupState.message}
          </p>
        )}

        {!setupState.enrollment && (
          <button
            className="min-h-11 rounded-[var(--brand-radius-sm)] bg-[var(--brand-blue)] px-4 py-2.5 font-medium text-white shadow-sm transition hover:bg-[var(--brand-blue-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none"
            disabled={setupPending}
            type="submit"
          >
            {setupPending ? "Preparing setup..." : "Set up authenticator"}
          </button>
        )}
      </form>

      {setupState.enrollment && (
        <form action={verificationAction} className="space-y-4" noValidate>
          <input
            name="factorId"
            type="hidden"
            value={setupState.enrollment.factorId}
          />
          <div className="space-y-2">
            <label
              className="block text-sm font-medium"
              htmlFor="setup-code"
            >
              Enter the 6-digit code from the app
            </label>
            <input
              autoComplete="one-time-code"
              className="min-h-11 w-full max-w-xs rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] bg-white px-3 py-2.5 text-slate-950 outline-none focus-visible:border-[var(--brand-blue)] focus-visible:ring-2 focus-visible:ring-blue-100"
              id="setup-code"
              inputMode="numeric"
              maxLength={6}
              name="code"
              pattern="[0-9]{6}"
              required
            />
          </div>
          {verificationState.message && (
            <p className="text-sm text-red-700" role="alert">
              {verificationState.message}
            </p>
          )}
          <button
            className="min-h-11 rounded-[var(--brand-radius-sm)] bg-[var(--brand-blue)] px-4 py-2.5 font-medium text-white shadow-sm transition hover:bg-[var(--brand-blue-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none"
            disabled={verificationPending}
            type="submit"
          >
            {verificationPending ? "Verifying..." : "Verify and continue"}
          </button>
        </form>
      )}
    </div>
  );
}
