"use client";

import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import {
  subscriptionStatuses,
  subscriptionStatusLabels,
  type SubscriptionFormField,
} from "@/lib/admin/subscriptions";
import type { SubscriptionStatus } from "@/lib/supabase/database.types";
import {
  createSubscription,
  updateSubscription,
  type SubscriptionActionState,
} from "./actions";

type ClientOption = { id: string; companyName: string };
type ServiceOption = { id: string; name: string; hourlyRateUsd: number };
type SubscriptionRecord = {
  id: string;
  hoursPerMonth: number;
  hourlyRateUsd: number;
  startDate: string;
  endDate: string | null;
  status: SubscriptionStatus;
  billingCycle?: "monthly" | "one_time";
  packageLinked?: boolean;
};

const initialState: SubscriptionActionState = {};

export function SubscriptionForm({
  clients = [],
  services = [],
  subscription,
}: {
  clients?: ClientOption[];
  services?: ServiceOption[];
  subscription?: SubscriptionRecord;
}) {
  const [state, action, pending] = useActionState(
    subscription ? updateSubscription : createSubscription,
    initialState
  );
  const prefix = subscription
    ? `subscription-${subscription.id}`
    : "new-subscription";

  return (
    <form action={action} aria-busy={pending} className="space-y-5">
      {subscription ? (
        <input name="subscriptionId" type="hidden" value={subscription.id} />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          <SelectField
            error={state.errors?.clientId}
            id={`${prefix}-client`}
            label="Client company"
            name="clientId"
            options={clients.map((client) => ({
              id: client.id,
              label: client.companyName,
            }))}
          />
          <SelectField
            error={state.errors?.serviceId}
            id={`${prefix}-service`}
            label="Active service and approved rate"
            name="serviceId"
            options={services.map((service) => ({
              id: service.id,
              label: `${service.name} — USD ${service.hourlyRateUsd.toFixed(2)} / hour`,
            }))}
          />
        </div>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        {subscription?.packageLinked ? (
          <>
            <input
              name="hoursPerMonth"
              type="hidden"
              value={subscription.hoursPerMonth}
            />
            <p className="self-end pb-2 text-sm leading-6 text-zinc-600">
              {subscription.billingCycle === "one_time"
                ? "Package hours"
                : "Hours per month"}
              : <strong>{subscription.hoursPerMonth.toFixed(2)}</strong>
            </p>
          </>
        ) : (
          <TextField
            error={state.errors?.hoursPerMonth}
            id={`${prefix}-hours`}
            label={
              subscription?.billingCycle === "one_time"
                ? "Package hours"
                : "Hours per month"
            }
            max="999999.99"
            min="0.01"
            name="hoursPerMonth"
            required
            step="0.01"
            defaultValue={subscription?.hoursPerMonth.toFixed(2) ?? ""}
          />
        )}
        {subscription?.packageLinked ? (
          <>
            <input
              name="hourlyRateUsd"
              type="hidden"
              value={subscription.hourlyRateUsd}
            />
            <p className="self-end pb-2 text-sm leading-6 text-zinc-600">
              Approved rate snapshot:{" "}
              <strong>USD {subscription.hourlyRateUsd.toFixed(2)} / hour</strong>
            </p>
          </>
        ) : subscription ? (
          <TextField
            error={state.errors?.hourlyRateUsd}
            hint="Enter only the approved rate for this client."
            id={`${prefix}-rate`}
            label="Approved rate snapshot (USD/hour)"
            max="9999999999.99"
            min="0.01"
            name="hourlyRateUsd"
            required
            step="0.01"
            defaultValue={subscription.hourlyRateUsd.toFixed(2)}
          />
        ) : (
          <p className="self-end pb-2 text-sm leading-6 text-zinc-600">
            The current approved catalogue rate is saved as this subscription’s
            rate snapshot.
          </p>
        )}
        {subscription?.packageLinked ? (
          <>
            <input
              name="startDate"
              type="hidden"
              value={subscription.startDate}
            />
            <input
              name="endDate"
              type="hidden"
              value={subscription.endDate ?? ""}
            />
            <p className="text-sm leading-6 text-zinc-600">
              Service dates: {subscription.startDate}
              {subscription.endDate ? ` to ${subscription.endDate}` : " onward"}
            </p>
          </>
        ) : (
          <>
            <TextField
              error={state.errors?.startDate}
              id={`${prefix}-start`}
              label="Start date"
              name="startDate"
              required
              type="date"
              defaultValue={subscription?.startDate ?? ""}
            />
            <TextField
              error={state.errors?.endDate}
              hint="Leave blank if there is no planned end date."
              id={`${prefix}-end`}
              label="End date (optional)"
              name="endDate"
              type="date"
              defaultValue={subscription?.endDate ?? ""}
            />
          </>
        )}
        {subscription && (
          <SelectField
            error={state.errors?.status}
            id={`${prefix}-status`}
            label="Status"
            name="status"
            options={subscriptionStatuses.map((status) => ({
              id: status,
              label: subscriptionStatusLabels[status],
            }))}
            defaultValue={subscription.status}
          />
        )}
      </div>

      <FormFeedback message={state.message} success={state.success} />
      <button
        className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        <span aria-live="polite">
          {pending
            ? subscription
              ? "Saving subscription..."
              : "Adding subscription..."
            : subscription
              ? "Save subscription"
              : "Add subscription"}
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
}: {
  defaultValue?: string;
  error?: string;
  id: string;
  label: string;
  name: "clientId" | "serviceId" | "status";
  options: { id: string; label: string }[];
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
        required
      >
        <option disabled value="">
          Choose an option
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
  defaultValue,
  error,
  hint,
  id,
  label,
  max,
  min,
  name,
  required = false,
  step,
  type = "number",
}: {
  defaultValue: string;
  error?: string;
  hint?: string;
  id: string;
  label: string;
  max?: string;
  min?: string;
  name: SubscriptionFormField;
  required?: boolean;
  step?: string;
  type?: "number" | "date";
}) {
  const descriptionId = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <input
        aria-describedby={descriptionId}
        aria-invalid={Boolean(error)}
        className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
        defaultValue={defaultValue}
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
      {!error && hint && (
        <p className="text-xs text-zinc-500" id={`${id}-hint`}>
          {hint}
        </p>
      )}
    </div>
  );
}
