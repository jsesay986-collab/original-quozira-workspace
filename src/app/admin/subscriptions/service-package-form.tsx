"use client";

import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import {
  createServicePackage,
  type SubscriptionActionState,
} from "./actions";

const initialState: SubscriptionActionState = {};

export function ServicePackageForm({
  clients,
  services,
  agents,
  defaultStartDate,
  defaultDueDate,
}: {
  clients: { id: string; companyName: string }[];
  services: { id: string; name: string; hourlyRateUsd: number }[];
  agents: { id: string; label: string }[];
  defaultStartDate: string;
  defaultDueDate: string;
}) {
  const [state, action, pending] = useActionState(
    createServicePackage,
    initialState
  );

  return (
    <form action={action} aria-busy={pending} className="space-y-5">
      <div className="grid gap-5 md:grid-cols-2">
        <SelectField
          error={state.errors?.clientId}
          id="package-client"
          label="Client company"
          name="clientId"
          options={clients.map((client) => ({
            id: client.id,
            label: client.companyName,
          }))}
        />
        <SelectField
          error={state.errors?.serviceId}
          id="package-service"
          label="Service and approved rate"
          name="serviceId"
          options={services.map((service) => ({
            id: service.id,
            label: `${service.name} — USD ${service.hourlyRateUsd.toFixed(2)} / hour`,
          }))}
        />
        <TextField
          error={state.errors?.hours}
          id="package-hours"
          label="Hours included"
          max="999999.99"
          min="0.01"
          name="hours"
          required
          step="0.01"
          type="number"
        />
        <SelectField
          error={state.errors?.billingCycle}
          id="package-cycle"
          label="Allowance period"
          name="billingCycle"
          options={[
            { id: "monthly", label: "Monthly allowance (resets monthly)" },
            { id: "one_time", label: "One-time hours (carry forward)" },
          ]}
        />
        <SelectField
          error={state.errors?.agentId}
          id="package-agent"
          label="Assign agent"
          name="agentId"
          options={agents}
        />
        <TextField
          defaultValue={defaultStartDate}
          error={state.errors?.startDate}
          id="package-start"
          label="Service start date"
          name="startDate"
          required
          type="date"
        />
        <TextField
          error={state.errors?.endDate}
          hint="Leave blank if the package has no planned end date."
          id="package-end"
          label="Service end date (optional)"
          name="endDate"
          type="date"
        />
        <TextField
          defaultValue={defaultDueDate}
          error={state.errors?.dueDate}
          id="package-due"
          label="Invoice due date"
          name="dueDate"
          required
          type="date"
        />
        <TextField
          error={state.errors?.numberPrefix}
          hint="Leave blank to use the standard invoice prefix."
          id="package-prefix"
          label="Invoice number prefix (optional)"
          maxLength={20}
          name="numberPrefix"
          type="text"
        />
      </div>

      <p className="text-sm leading-6 text-zinc-600">
        The invoice will appear in the client’s Billing workspace with an in-app
        notification. The package stays locked until Finance approves full
        payment; recorded billable time then reduces the included-hour balance.
        Monthly allowances cover one calendar month and are not auto-billed; set
        that month’s end date and create a new invoice for each renewal.
      </p>

      <FormFeedback message={state.message} success={state.success} />
      <button
        className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending || clients.length === 0 || services.length === 0 || agents.length === 0}
        type="submit"
      >
        {pending ? "Creating invoice..." : "Create package and send invoice"}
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
}: {
  error?: string;
  id: string;
  label: string;
  name: "clientId" | "serviceId" | "billingCycle" | "agentId";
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
        defaultValue=""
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
  maxLength,
  min,
  name,
  required = false,
  step,
  type = "date",
}: {
  defaultValue?: string;
  error?: string;
  hint?: string;
  id: string;
  label: string;
  max?: string;
  maxLength?: number;
  min?: string;
  name:
    | "hours"
    | "startDate"
    | "endDate"
    | "dueDate"
    | "numberPrefix";
  required?: boolean;
  step?: string;
  type?: "date" | "number" | "text";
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
