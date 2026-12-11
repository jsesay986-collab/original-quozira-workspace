"use client";

import { useActionState } from "react";
import {
  updatePortalProfile,
  type PortalProfileActionState,
} from "../actions";
import { FormFeedback } from "@/components/form-feedback";

const initialState: PortalProfileActionState = {};

export function PortalProfileForm({
  initialValues,
}: {
  initialValues: {
    fullName: string;
    phone: string;
  };
}) {
  const [state, action, pending] = useActionState(
    updatePortalProfile,
    initialState
  );

  return (
    <form action={action} aria-busy={pending} className="space-y-4">
      <div className="space-y-2">
        <label className="block text-sm font-medium" htmlFor="fullName">
          Your name
        </label>
        <input
          aria-describedby={state.errors?.fullName ? "full-name-error" : undefined}
          aria-invalid={Boolean(state.errors?.fullName)}
          autoComplete="name"
          className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 outline-none focus:border-zinc-700 focus:ring-2 focus:ring-zinc-200"
          defaultValue={initialValues.fullName}
          id="fullName"
          maxLength={120}
          name="fullName"
          required
        />
        {state.errors?.fullName && (
          <p className="text-sm text-red-700" id="full-name-error">
            {state.errors.fullName}
          </p>
        )}
      </div>
      <div className="space-y-2">
        <label className="block text-sm font-medium" htmlFor="phone">
          Phone number
        </label>
        <input
          aria-describedby={state.errors?.phone ? "phone-error" : undefined}
          aria-invalid={Boolean(state.errors?.phone)}
          autoComplete="tel"
          className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 outline-none focus:border-zinc-700 focus:ring-2 focus:ring-zinc-200"
          defaultValue={initialValues.phone}
          id="phone"
          maxLength={32}
          name="phone"
          type="tel"
        />
        {state.errors?.phone && (
          <p className="text-sm text-red-700" id="phone-error">
            {state.errors.phone}
          </p>
        )}
      </div>
      <FormFeedback message={state.message} success={state.success} />
      <button
        className="inline-flex min-h-11 items-center rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        <span aria-live="polite">
          {pending ? "Saving details..." : "Save contact details"}
        </span>
      </button>
    </form>
  );
}
