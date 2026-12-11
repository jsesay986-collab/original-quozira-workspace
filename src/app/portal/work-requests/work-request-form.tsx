"use client";

import { useActionState } from "react";
import {
  workRequestPriorities,
  workRequestPriorityLabels,
} from "@/lib/admin/work-requests";
import { FormFeedback } from "@/components/form-feedback";
import {
  createWorkRequest,
  type WorkRequestActionState,
} from "./actions";

type ServiceOption = { id: string; name: string };

const initialState: WorkRequestActionState = {};

export function WorkRequestForm({
  services,
}: {
  services: ServiceOption[];
}) {
  const [state, action, pending] = useActionState(createWorkRequest, initialState);

  return (
    <form action={action} aria-busy={pending} className="space-y-5">
      <div className="space-y-2">
        <label className="block text-sm font-medium" htmlFor="request-title">
          What do you need?
        </label>
        <input
          aria-describedby={
            state.errors?.title ? "request-title-error" : undefined
          }
          aria-invalid={Boolean(state.errors?.title)}
          className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          id="request-title"
          maxLength={200}
          name="title"
          required
        />
        {state.errors?.title && (
          <p className="text-sm text-red-700" id="request-title-error">
            {state.errors.title}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <label
          className="block text-sm font-medium"
          htmlFor="request-description"
        >
          Request details
        </label>
        <textarea
          aria-describedby={
            state.errors?.description
              ? "request-description-error"
              : "request-description-hint"
          }
          aria-invalid={Boolean(state.errors?.description)}
          className="min-h-32 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          id="request-description"
          maxLength={8000}
          name="description"
          required
          rows={4}
        />
        <p className="text-xs text-zinc-500" id="request-description-hint">
          Do not include passwords, payment information, or other confidential
          account credentials.
        </p>
        {state.errors?.description && (
          <p className="text-sm text-red-700" id="request-description-error">
            {state.errors.description}
          </p>
        )}
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <SelectField
          error={state.errors?.serviceId}
          id="request-service"
          label="Related service (optional)"
          name="serviceId"
          options={services.map((service) => ({
            id: service.id,
            label: service.name,
          }))}
        />
        <SelectField
          error={state.errors?.priority}
          id="request-priority"
          label="Priority"
          name="priority"
          options={workRequestPriorities.map((priority) => ({
            id: priority,
            label: workRequestPriorityLabels[priority],
          }))}
          defaultValue="normal"
          required
        />
      </div>

      <FormFeedback message={state.message} success={state.success} />
      <button
        className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        <span aria-live="polite">
          {pending ? "Submitting request..." : "Submit work request"}
        </span>
      </button>
    </form>
  );
}

function SelectField({
  defaultValue,
  error,
  id,
  label,
  name,
  options,
  required = false,
}: {
  defaultValue?: string;
  error?: string;
  id: string;
  label: string;
  name: "serviceId" | "priority";
  options: { id: string; label: string }[];
  required?: boolean;
}) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <select
        aria-describedby={error ? `${id}-error` : undefined}
        aria-invalid={Boolean(error)}
        className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
        defaultValue={defaultValue ?? ""}
        id={id}
        name={name}
        required={required}
      >
        <option value="">
          {required ? "Choose an option" : "No specific service"}
        </option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <p className="text-sm text-red-700" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}

