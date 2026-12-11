"use client";

import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import type { TimeEntryField } from "@/lib/admin/time-entries";
import { createTimeEntry, type TimeEntryActionState } from "./actions";

type SubscriptionOption = {
  id: string;
  clientName: string;
  serviceName: string;
  hoursPerMonth: number;
};

type ProjectOption = {
  id: string;
  clientName: string;
  name: string;
};

const initialState: TimeEntryActionState = {};

export function TimeEntryForm({
  projects,
  subscriptions,
}: {
  projects: ProjectOption[];
  subscriptions: SubscriptionOption[];
}) {
  const [state, action, pending] = useActionState(
    createTimeEntry,
    initialState
  );

  return (
    <form action={action} aria-busy={pending} className="space-y-5">
      <div className="grid gap-5 md:grid-cols-2">
        <SelectField
          error={state.errors?.subscriptionId}
          id="time-entry-subscription"
          label="Client service subscription"
          name="subscriptionId"
          options={subscriptions.map((subscription) => ({
            id: subscription.id,
            label: `${subscription.clientName} — ${subscription.serviceName} (${subscription.hoursPerMonth.toFixed(2)} hours/month)`,
          }))}
          required
        />
        <SelectField
          error={state.errors?.projectId}
          id="time-entry-project"
          label="Project (optional)"
          name="projectId"
          options={projects.map((project) => ({
            id: project.id,
            label: `${project.clientName} — ${project.name}`,
          }))}
        />
        <TextField
          error={state.errors?.workDate}
          id="time-entry-date"
          label="Work date"
          name="workDate"
          required
          type="date"
        />
        <TextField
          error={state.errors?.hours}
          id="time-entry-hours"
          label="Hours"
          max="24"
          min="0.01"
          name="hours"
          required
          step="0.01"
          type="number"
        />
      </div>

      <div className="space-y-2">
        <label
          className="block text-sm font-medium"
          htmlFor="time-entry-description"
        >
          Work description
        </label>
        <textarea
          aria-describedby={
            state.errors?.description ? "time-entry-description-error" : undefined
          }
          aria-invalid={Boolean(state.errors?.description)}
          className="min-h-24 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          id="time-entry-description"
          maxLength={2000}
          name="description"
          rows={3}
        />
        {state.errors?.description && (
          <p
            className="text-sm text-red-700"
            id="time-entry-description-error"
          >
            {state.errors.description}
          </p>
        )}
      </div>

      <div className="flex items-start gap-3">
        <input
          className="mt-1 size-5 rounded border-zinc-300 text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          defaultChecked
          id="time-entry-billable"
          name="billable"
          type="checkbox"
        />
        <label className="text-sm leading-6" htmlFor="time-entry-billable">
          Billable time
        </label>
      </div>

      <FormFeedback message={state.message} success={state.success} />
      <button
        className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        <span aria-live="polite">
          {pending ? "Saving time entry..." : "Save time entry"}
        </span>
      </button>
    </form>
  );
}

function SelectField({
  error,
  id,
  label,
  name,
  options,
  required = false,
}: {
  error?: string;
  id: string;
  label: string;
  name: "subscriptionId" | "projectId";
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
        defaultValue=""
        id={id}
        name={name}
        required={required}
      >
        <option value="">
          {required ? "Choose a subscription" : "No project"}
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

function TextField({
  error,
  id,
  label,
  max,
  min,
  name,
  required = false,
  step,
  type,
}: {
  error?: string;
  id: string;
  label: string;
  max?: string;
  min?: string;
  name: Extract<TimeEntryField, "workDate" | "hours">;
  required?: boolean;
  step?: string;
  type: "date" | "number";
}) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <input
        aria-describedby={error ? `${id}-error` : undefined}
        aria-invalid={Boolean(error)}
        className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
        id={id}
        max={max}
        min={min}
        name={name}
        required={required}
        step={step}
        type={type}
      />
      {error && (
        <p className="text-sm text-red-700" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}
