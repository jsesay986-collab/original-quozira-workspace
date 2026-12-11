"use client";

import { useActionState } from "react";
import {
  inviteClientUser,
  type ClientUserActionState,
} from "./actions";
import { FormFeedback } from "@/components/form-feedback";

const initialState: ClientUserActionState = {};

export function ClientUserInviteForm({ clientId }: { clientId: string }) {
  const [state, action, pending] = useActionState(inviteClientUser, initialState);

  return (
    <form action={action} aria-busy={pending} className="space-y-4">
      <input name="clientId" type="hidden" value={clientId} />
      <input name="role" type="hidden" value="client" />
      <div className="space-y-2">
        <label className="block text-sm font-medium" htmlFor="invite-full-name">
          Full name
        </label>
        <input
          aria-describedby={
            state.errors?.fullName ? "invite-full-name-error" : undefined
          }
          aria-invalid={Boolean(state.errors?.fullName)}
          autoComplete="name"
          className={inputClass}
          id="invite-full-name"
          maxLength={120}
          name="fullName"
          required
        />
        {state.errors?.fullName && (
          <p className="text-sm text-red-700" id="invite-full-name-error">
            {state.errors.fullName}
          </p>
        )}
      </div>
      <div className="space-y-2">
        <label className="block text-sm font-medium" htmlFor="invite-email">
          Client email address
        </label>
        <input
          aria-describedby={
            state.errors?.email ? "invite-email-error" : "invite-email-help"
          }
          aria-invalid={Boolean(state.errors?.email)}
          autoComplete="email"
          className={inputClass}
          id="invite-email"
          maxLength={254}
          name="email"
          required
          type="email"
        />
        {state.errors?.email ? (
          <p className="text-sm text-red-700" id="invite-email-error">
            {state.errors.email}
          </p>
        ) : (
          <p className="text-xs text-slate-500" id="invite-email-help">
            An invitation link will be sent to this address.
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label className="block text-sm font-medium" htmlFor="invite-role">
            Role
          </label>
          <input
            className={`${inputClass} bg-slate-50 text-slate-700`}
            id="invite-role"
            readOnly
            aria-readonly="true"
            value="Client"
          />
          <p className="text-xs text-slate-500">
            Client access is fixed by this invitation and cannot be changed here.
          </p>
        </div>
        <div className="space-y-2">
          <label className="block text-sm font-medium" htmlFor="invite-position">
            Position / job title (optional)
          </label>
          <input
            aria-describedby={
              state.errors?.position ? "invite-position-error" : undefined
            }
            aria-invalid={Boolean(state.errors?.position)}
            className={inputClass}
            id="invite-position"
            maxLength={120}
            name="position"
            placeholder="For example, Operations Director"
          />
          {state.errors?.position && (
            <p className="text-sm text-red-700" id="invite-position-error">
              {state.errors.position}
            </p>
          )}
        </div>
      </div>

      <FormFeedback message={state.message} success={state.success} />

      <button
        className="inline-flex min-h-11 items-center rounded-[var(--brand-radius-sm)] bg-[var(--brand-blue)] px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-[var(--brand-blue-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        <span aria-live="polite">
          {pending ? "Sending invitation..." : "Invite client user"}
        </span>
      </button>
    </form>
  );
}

const inputClass =
  "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]";
