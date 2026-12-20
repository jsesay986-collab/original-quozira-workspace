"use client";

import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import {
  configureConnectWebsiteWidget,
  type ConnectWidgetActionState,
} from "./actions";

const initialState: ConnectWidgetActionState = {};

export function ConnectWidgetSetupForm({
  domains,
}: {
  domains: string;
}) {
  const [state, action, pending] = useActionState(
    configureConnectWebsiteWidget,
    initialState
  );

  return (
    <form action={action} aria-busy={pending} className="space-y-4">
      <label className="block space-y-2 text-sm font-medium" htmlFor="connect-domains">
        Approved website domains
        <input
          autoComplete="url"
          className="min-h-11 w-full rounded-lg border border-[var(--brand-border)] bg-[var(--brand-card)] px-3 py-2 text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-navy)] disabled:opacity-60"
          defaultValue={domains}
          disabled={pending}
          id="connect-domains"
          name="domains"
          placeholder="quozira.com, www.quozira.com"
          required
        />
      </label>
      <p className="text-sm leading-6 text-[var(--brand-muted)]">
        Saving replaces the approved list. Enter exact hostnames, separated by
        commas, and include both the main domain and www version if your website
        uses both.
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FormFeedback message={state.message} success={state.success} />
        <button
          className="min-h-11 rounded-lg bg-[var(--brand-blue)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-blue-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] disabled:cursor-not-allowed disabled:opacity-60"
          disabled={pending}
          type="submit"
        >
          {pending ? "Saving..." : "Save website domains"}
        </button>
      </div>
    </form>
  );
}
