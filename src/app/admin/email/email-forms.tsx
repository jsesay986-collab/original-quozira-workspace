"use client";

import { useActionState, useEffect, useRef } from "react";
import { FormFeedback } from "@/components/form-feedback";
import {
  saveStaffEmailMailbox,
  sendManualStaffEmail,
  type StaffEmailActionState,
} from "./actions";

type MailboxSummary = {
  smtp_host: string;
  smtp_port: number;
  smtp_username: string;
  sender_email: string;
  updated_at: string;
};

const initialState: StaffEmailActionState = {};
const inputClass =
  "mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-950";

export function StaffMailboxForm({
  profileId,
  profileEmail,
  mailbox,
  encryptionKeyConfigured,
}: {
  profileId: string;
  profileEmail: string;
  mailbox: MailboxSummary | null;
  encryptionKeyConfigured: boolean;
}) {
  const [state, action, pending] = useActionState(
    saveStaffEmailMailbox,
    initialState
  );
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.success) formRef.current?.reset();
  }, [state]);

  if (!encryptionKeyConfigured) {
    return (
      <p className="text-sm leading-6 text-amber-900">
        Configure STAFF_EMAIL_ENCRYPTION_KEY on the server before adding
        mailbox credentials. This key is separate from Zoho and Supabase
        credentials.
      </p>
    );
  }

  return (
    <form
      action={action}
      aria-busy={pending}
      className="space-y-4"
      ref={formRef}
    >
      <input name="profileId" type="hidden" value={profileId} />
      {mailbox && (
        <p className="text-sm text-slate-700">
          Configured sender: <strong>{mailbox.sender_email}</strong>
          <br />
          SMTP: {mailbox.smtp_host}:{mailbox.smtp_port}
        </p>
      )}
      <div>
        <label className="block text-sm font-medium text-slate-800" htmlFor="smtpHost">
          Zoho SMTP server
        </label>
        <select
          className={inputClass}
          defaultValue={mailbox?.smtp_host ?? "smtp.zoho.eu"}
          id="smtpHost"
          name="smtpHost"
          required
        >
          <option value="smtp.zoho.eu">smtp.zoho.eu</option>
          <option value="smtppro.zoho.eu">smtppro.zoho.eu</option>
        </select>
      </div>
      <div>
        <label className="block text-sm font-medium text-slate-800" htmlFor="smtpPort">
          SMTP port
        </label>
        <select
          className={inputClass}
          defaultValue={String(mailbox?.smtp_port ?? 465)}
          id="smtpPort"
          name="smtpPort"
          required
        >
          <option value="465">465 (SSL)</option>
          <option value="587">587 (STARTTLS)</option>
        </select>
      </div>
      <div>
        <label
          className="block text-sm font-medium text-slate-800"
          htmlFor="mailboxEmail"
        >
          Zoho mailbox email
        </label>
        <input
          autoComplete="email"
          className={inputClass}
          defaultValue={mailbox?.smtp_username ?? profileEmail}
          id="mailboxEmail"
          maxLength={254}
          name="mailboxEmail"
          required
          type="email"
        />
        <p className="mt-1 text-xs leading-5 text-slate-600">
          The sender address will be this same mailbox address.
        </p>
      </div>
      <div>
        <label
          className="block text-sm font-medium text-slate-800"
          htmlFor="mailboxPassword"
        >
          Zoho app password
        </label>
        <input
          autoComplete="new-password"
          className={inputClass}
          id="mailboxPassword"
          maxLength={512}
          name="password"
          required={!mailbox}
          type="password"
        />
        <p className="mt-1 text-xs leading-5 text-slate-600">
          {mailbox
            ? "Leave blank to keep the current password. Enter a new app password to replace it."
            : "Use a Zoho app password, not your normal account password."}
        </p>
      </div>
      <FormFeedback message={state.message} success={state.success} />
      <button
        className="min-h-11 rounded-lg bg-[var(--brand-blue)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Saving mailbox..." : "Save mailbox"}
      </button>
    </form>
  );
}

export function ManualStaffEmailForm() {
  const [state, action, pending] = useActionState(
    sendManualStaffEmail,
    initialState
  );

  return (
    <form action={action} aria-busy={pending} className="space-y-4">
      <div>
        <label
          className="block text-sm font-medium text-slate-800"
          htmlFor="recipientEmail"
        >
          To
        </label>
        <input
          autoComplete="email"
          className={inputClass}
          id="recipientEmail"
          maxLength={254}
          name="recipientEmail"
          required
          type="email"
        />
      </div>
      <div>
        <label
          className="block text-sm font-medium text-slate-800"
          htmlFor="emailSubject"
        >
          Subject
        </label>
        <input
          className={inputClass}
          id="emailSubject"
          maxLength={200}
          name="subject"
          required
        />
      </div>
      <div>
        <label
          className="block text-sm font-medium text-slate-800"
          htmlFor="emailBody"
        >
          Message
        </label>
        <textarea
          className={`${inputClass} min-h-40`}
          id="emailBody"
          maxLength={10_000}
          name="body"
          required
          rows={8}
        />
      </div>
      <p className="text-xs leading-5 text-slate-600">
        Messages are sent from your configured Zoho mailbox. This does not
        automatically email clients when tickets or work requests change.
      </p>
      <FormFeedback message={state.message} success={state.success} />
      <button
        className="min-h-11 rounded-lg bg-[var(--brand-blue)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Sending email..." : "Send email"}
      </button>
    </form>
  );
}
