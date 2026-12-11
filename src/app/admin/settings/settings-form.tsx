"use client";

import { useActionState } from "react";
import type { ReactNode } from "react";
import {
  saveWorkspaceSettings,
  type WorkspaceSettingsActionState,
} from "./actions";
import type { WorkspaceSettings } from "@/lib/admin/settings";

const initialState: WorkspaceSettingsActionState = {};

export function WorkspaceSettingsForm({
  settings,
}: {
  settings: WorkspaceSettings;
}) {
  const [state, action, pending] = useActionState(
    saveWorkspaceSettings,
    initialState
  );

  return (
    <form action={action} className="space-y-8">
      <SettingsSection title="Company profile">
        <TextField
          name="companyName"
          label="Company name"
          value={settings.companyName}
          error={state.errors?.companyName}
        />
        <TextField
          name="legalName"
          label="Legal name"
          value={settings.legalName}
          error={state.errors?.legalName}
        />
        <TextField
          name="billingEmail"
          label="Billing email address"
          type="email"
          value={settings.billingEmail}
          error={state.errors?.billingEmail}
        />
        <TextField
          name="phone"
          label="Business phone"
          type="tel"
          value={settings.phone}
          error={state.errors?.phone}
        />
        <TextField
          name="address"
          label="Business address"
          value={settings.address}
          error={state.errors?.address}
        />
      </SettingsSection>

      <SettingsSection title="Support and email addresses">
        <TextField
          name="supportHours"
          label="Support hours"
          value={settings.supportHours}
          error={state.errors?.supportHours}
          hint="Enter the hours and timezone your clients should see."
        />
        <TextField
          name="supportEmail"
          label="Support email address"
          type="email"
          value={settings.supportEmail}
          error={state.errors?.supportEmail}
        />
        <TextField
          name="financeEmail"
          label="Finance email address"
          type="email"
          value={settings.financeEmail}
          error={state.errors?.financeEmail}
        />
        <p className="text-sm leading-6 text-amber-800" role="status">
          These addresses are saved as workspace details only. Email sending is
          not configured or tested by this application yet.
        </p>
      </SettingsSection>

      <SettingsSection title="Invoice defaults">
        <div className="space-y-2">
          <label className="block text-sm font-medium" htmlFor="currency">
            Currency
          </label>
          <input name="currency" type="hidden" value="USD" />
          <input
            className="min-h-11 w-full rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] bg-slate-100 px-3 py-2.5 text-slate-700 sm:max-w-sm"
            id="currency"
            readOnly
            value="USD"
          />
          <p className="text-xs text-zinc-500">
            USD is the configured workspace currency.
          </p>
        </div>
        <TextField
          name="invoicePrefix"
          label="Invoice number prefix"
          value={settings.invoicePrefix}
          error={state.errors?.invoicePrefix}
          hint="Optional. Leave blank until you choose a numbering format."
        />
        <TextField
          name="paymentTermsDays"
          label="Default payment terms (days)"
          type="number"
          value={settings.paymentTermsDays}
          error={state.errors?.paymentTermsDays}
          hint="Optional. Use a whole number from 1 to 365."
        />
      </SettingsSection>

      {state.message && (
        <p className="text-sm text-emerald-800" role="status">
          {state.message}
        </p>
      )}

      <button
        className="min-h-11 rounded-[var(--brand-radius-sm)] bg-[var(--brand-blue)] px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-[var(--brand-blue-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none"
        disabled={pending}
        type="submit"
      >
        {pending ? "Saving settings..." : "Save settings"}
      </button>
    </form>
  );
}

function SettingsSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-5 rounded-[var(--brand-radius-lg)] border border-[var(--brand-border)] bg-white p-5 shadow-[var(--brand-shadow-card)] sm:p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="grid gap-5 md:grid-cols-2">{children}</div>
    </section>
  );
}

function TextField({
  name,
  label,
  value,
  error,
  hint,
  type = "text",
}: {
  name: keyof WorkspaceSettings;
  label: string;
  value: string;
  error?: string;
  hint?: string;
  type?: "text" | "email" | "tel" | "number";
}) {
  const descriptionId = error ? `${name}-error` : hint ? `${name}-hint` : undefined;

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium" htmlFor={name}>
        {label}
      </label>
      <input
        aria-describedby={descriptionId}
        aria-invalid={Boolean(error)}
        className="min-h-11 w-full rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] bg-white px-3 py-2.5 text-slate-950 outline-none transition focus:border-[var(--brand-blue)] focus:ring-2 focus:ring-blue-100 motion-reduce:transition-none"
        id={name}
        max={type === "number" ? 365 : undefined}
        min={type === "number" ? 1 : undefined}
        name={name}
        type={type}
        defaultValue={value}
      />
      {error && (
        <p className="text-sm text-red-700" id={`${name}-error`}>
          {error}
        </p>
      )}
      {!error && hint && (
        <p className="text-xs text-zinc-500" id={`${name}-hint`}>
          {hint}
        </p>
      )}
    </div>
  );
}
