"use client";

import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import {
  requestTestEmail,
  saveNotificationPreferences,
  type NotificationActionState,
} from "./actions";

const initialState: NotificationActionState = {};

export function NotificationPreferencesForm({
  preferences,
  showBillingUpdates,
  showDocumentUpdates,
}: {
  preferences: {
    in_app_enabled: boolean;
    email_enabled: boolean;
    ticket_updates: boolean;
    work_request_updates: boolean;
    chat_messages: boolean;
    billing_updates?: boolean;
    document_updates?: boolean;
  };
  showBillingUpdates: boolean;
  showDocumentUpdates: boolean;
}) {
  const [state, action, pending] = useActionState(
    saveNotificationPreferences,
    initialState
  );

  return (
    <form action={action} aria-busy={pending} className="space-y-4 rounded-[var(--brand-radius-lg)] border border-[var(--brand-border)] bg-white p-5 shadow-[var(--brand-shadow-card)]">
      <h2 className="text-lg font-semibold">Notification preferences</h2>
      {[
        ["inAppEnabled", "In-app notifications", preferences.in_app_enabled],
        ["emailEnabled", "Email notifications", preferences.email_enabled],
        ["ticketUpdates", "Support ticket updates", preferences.ticket_updates],
        ["workRequestUpdates", "Work-request updates", preferences.work_request_updates],
        ["chatMessages", "Chat messages", preferences.chat_messages],
        ...(showBillingUpdates
          ? [["billingUpdates", "Service invoice notifications", preferences.billing_updates ?? true]]
          : []),
        ...(showDocumentUpdates
          ? [["documentUpdates", "Client document updates", preferences.document_updates ?? true]]
          : []),
      ].map(([name, label, checked]) => (
        <label className="flex min-h-11 items-center gap-3 text-sm" key={String(name)}>
          <input
            className="size-5"
            defaultChecked={Boolean(checked)}
            name={String(name)}
            type="checkbox"
          />
          {String(label)}
        </label>
      ))}
      <FormFeedback message={state.message} success={state.success} />
      <button
        className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Saving..." : "Save preferences"}
      </button>
    </form>
  );
}

export function TestEmailForm() {
  const [state, action, pending] = useActionState(requestTestEmail, initialState);

  return (
    <form action={action} aria-busy={pending} className="space-y-3">
      <label className="block text-sm font-medium" htmlFor="test-email-recipient">
        Test recipient
      </label>
      <input
        className="min-h-11 w-full max-w-md rounded-lg border border-zinc-300 px-3 py-2.5"
        id="test-email-recipient"
        name="recipientEmail"
        placeholder="admin@example.com"
        type="email"
      />
      <FormFeedback message={state.message} success={state.success} />
      <button
        className="min-h-11 rounded-lg border border-zinc-300 px-4 py-2.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Checking..." : "Request test email"}
      </button>
    </form>
  );
}
