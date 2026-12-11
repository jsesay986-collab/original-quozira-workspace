"use client";

import { useActionState } from "react";
import {
  createClientCompany,
  updateClientCompany,
  type ClientCompanyActionState,
} from "./actions";
import type { ClientCompanyStatus } from "@/lib/supabase/database.types";

type ClientCompanyValues = {
  id?: string;
  company_name?: string;
  legal_name?: string | null;
  billing_email?: string | null;
  billing_address?: string | null;
  country?: string | null;
  industry?: string | null;
  status?: ClientCompanyStatus;
};

const initialState: ClientCompanyActionState = {};

export function ClientCompanyForm({
  company,
}: {
  company?: ClientCompanyValues;
}) {
  const actionFunction = company ? updateClientCompany : createClientCompany;
  const [state, action, pending] = useActionState(actionFunction, initialState);

  return (
    <form action={action} className="space-y-6">
      {company?.id && (
        <input name="clientId" type="hidden" value={company.id} />
      )}

      <section className="grid gap-5 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:grid-cols-2 sm:p-6">
        <TextField
          name="companyName"
          label="Company name"
          defaultValue={company?.company_name ?? ""}
          error={state.errors?.companyName}
          required
        />
        <TextField
          name="legalName"
          label="Legal name"
          defaultValue={company?.legal_name ?? ""}
          error={state.errors?.legalName}
        />
        <TextField
          name="billingEmail"
          label="Billing email"
          type="email"
          defaultValue={company?.billing_email ?? ""}
          error={state.errors?.billingEmail}
        />
        <TextField
          name="billingAddress"
          label="Billing address"
          defaultValue={company?.billing_address ?? ""}
          error={state.errors?.billingAddress}
        />
        <TextField
          name="country"
          label="Country"
          defaultValue={company?.country ?? ""}
          error={state.errors?.country}
        />
        <TextField
          name="industry"
          label="Industry"
          defaultValue={company?.industry ?? ""}
          error={state.errors?.industry}
        />

        <div className="space-y-2 sm:col-span-2">
          <label className="block text-sm font-medium" htmlFor="status">
            Company status
          </label>
          <select
            aria-describedby={state.errors?.status ? "status-error" : undefined}
            aria-invalid={Boolean(state.errors?.status)}
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 outline-none focus:border-zinc-700 focus:ring-2 focus:ring-zinc-200 sm:max-w-sm"
            defaultValue={company?.status ?? "lead"}
            id="status"
            name="status"
          >
            <option value="lead">Lead</option>
            <option value="active">Active</option>
            <option value="paused">Paused</option>
            <option value="ended">Ended</option>
          </select>
          {state.errors?.status && (
            <p className="text-sm text-red-700" id="status-error">
              {state.errors.status}
            </p>
          )}
        </div>
      </section>

      {state.message && (
        <p
          className={
            state.message.includes("saved")
              ? "text-sm text-emerald-800"
              : "text-sm text-red-700"
          }
          role={state.message.includes("saved") ? "status" : "alert"}
        >
          {state.message}
        </p>
      )}

      <button
        className="rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending
          ? "Saving company..."
          : company
            ? "Save company"
            : "Create company"}
      </button>
    </form>
  );
}

function TextField({
  name,
  label,
  defaultValue,
  error,
  required = false,
  type = "text",
}: {
  name:
    | "companyName"
    | "legalName"
    | "billingEmail"
    | "billingAddress"
    | "country"
    | "industry";
  label: string;
  defaultValue: string;
  error?: string;
  required?: boolean;
  type?: "text" | "email";
}) {
  const errorId = `${name}-error`;

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium" htmlFor={name}>
        {label}
      </label>
      <input
        aria-describedby={error ? errorId : undefined}
        aria-invalid={Boolean(error)}
        autoComplete={name === "billingEmail" ? "email" : undefined}
        className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 outline-none focus:border-zinc-700 focus:ring-2 focus:ring-zinc-200"
        id={name}
        maxLength={name === "billingAddress" ? 1000 : 254}
        name={name}
        required={required}
        type={type}
        defaultValue={defaultValue}
      />
      {error && (
        <p className="text-sm text-red-700" id={errorId}>
          {error}
        </p>
      )}
    </div>
  );
}
