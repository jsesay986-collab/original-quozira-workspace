"use client";

import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import {
  serviceCategories,
  serviceCategoryLabels,
  type ServiceField,
} from "@/lib/admin/services";
import {
  createService,
  updateService,
  type ServiceActionState,
} from "./actions";

type ServiceFormRecord = {
  id: string;
  name: string;
  category: (typeof serviceCategories)[number];
  description: string;
  hourlyRateUsd: number;
  active: boolean;
};

const initialState: ServiceActionState = {};

export function ServiceForm({ service }: { service?: ServiceFormRecord }) {
  const [state, action, pending] = useActionState(
    service ? updateService : createService,
    initialState
  );
  const prefix = service ? `service-${service.id}` : "new-service";

  return (
    <form action={action} className="space-y-5">
      {service && (
        <input name="serviceId" type="hidden" value={service.id} />
      )}

      <div className="grid gap-5 md:grid-cols-2">
        <TextField
          error={state.errors?.name}
          id={`${prefix}-name`}
          label="Service name"
          name="name"
          required
          defaultValue={service?.name ?? ""}
          maxLength={160}
        />

        <div className="space-y-2">
          <label
            className="block text-sm font-medium"
            htmlFor={`${prefix}-category`}
          >
            Category
          </label>
          <select
            aria-describedby={
              state.errors?.category ? `${prefix}-category-error` : undefined
            }
            aria-invalid={Boolean(state.errors?.category)}
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            defaultValue={service?.category ?? serviceCategories[0]}
            id={`${prefix}-category`}
            name="category"
            required
          >
            {serviceCategories.map((category) => (
              <option key={category} value={category}>
                {serviceCategoryLabels[category]}
              </option>
            ))}
          </select>
          {state.errors?.category && (
            <p
              className="text-sm text-red-700"
              id={`${prefix}-category-error`}
            >
              {state.errors.category}
            </p>
          )}
        </div>

        <TextField
          error={state.errors?.hourlyRateUsd}
          hint="Enter only a rate from your approved price list. 0 means unspecified, not a confirmed free service."
          id={`${prefix}-rate`}
          label="Hourly rate (USD)"
          max="9999999999.99"
          min="0"
          name="hourlyRateUsd"
          required
          step="0.01"
          type="number"
          defaultValue={service?.hourlyRateUsd.toFixed(2) ?? "0.00"}
        />

        <div className="flex items-center gap-3 self-end pb-2">
          <input
            className="size-5 rounded border-zinc-300 text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            defaultChecked={service?.active ?? true}
            id={`${prefix}-active`}
            name="active"
            type="checkbox"
          />
          <label className="text-sm font-medium" htmlFor={`${prefix}-active`}>
            Available to clients with an active subscription
          </label>
        </div>
      </div>

      <div className="space-y-2">
        <label
          className="block text-sm font-medium"
          htmlFor={`${prefix}-description`}
        >
          Description
        </label>
        <textarea
          aria-describedby={
            state.errors?.description
              ? `${prefix}-description-error`
              : undefined
          }
          aria-invalid={Boolean(state.errors?.description)}
          className="min-h-24 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          defaultValue={service?.description ?? ""}
          id={`${prefix}-description`}
          maxLength={4000}
          name="description"
          rows={3}
        />
        {state.errors?.description && (
          <p
            className="text-sm text-red-700"
            id={`${prefix}-description-error`}
          >
            {state.errors.description}
          </p>
        )}
      </div>

      <FormFeedback message={state.message} success={state.success} />
      <button
        className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending
          ? service
            ? "Saving service..."
            : "Creating service..."
          : service
            ? "Save service"
            : "Create service"}
      </button>
    </form>
  );
}

function TextField({
  defaultValue,
  error,
  hint,
  id,
  label,
  maxLength,
  min,
  name,
  required = false,
  step,
  type = "text",
  max,
}: {
  defaultValue: string;
  error?: string;
  hint?: string;
  id: string;
  label: string;
  maxLength?: number;
  min?: string;
  name: ServiceField;
  required?: boolean;
  step?: string;
  type?: "text" | "number";
  max?: string;
}) {
  const descriptionId = error
    ? `${id}-error`
    : hint
      ? `${id}-hint`
      : undefined;

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <input
        aria-describedby={descriptionId}
        aria-invalid={Boolean(error)}
        className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
        defaultValue={defaultValue}
        id={id}
        max={max}
        maxLength={maxLength}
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
      {!error && hint && (
        <p className="text-xs text-zinc-500" id={`${id}-hint`}>
          {hint}
        </p>
      )}
    </div>
  );
}
