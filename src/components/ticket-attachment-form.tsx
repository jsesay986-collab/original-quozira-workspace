"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FormFeedback } from "@/components/form-feedback";

export function TicketAttachmentForm({
  isInternal = false,
  ticketId,
}: {
  isInternal?: boolean;
  ticketId: string;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const form = event.currentTarget;
    setPending(true);
    setMessage("");
    setSuccess(false);
    try {
      const response = await fetch("/api/support/tickets/attachments", {
        method: "POST",
        body: new FormData(form),
      });
      const payload: { message?: string } = await response.json();
      if (!response.ok) {
        setMessage(payload.message ?? "The attachment could not be uploaded.");
        return;
      }

      setSuccess(true);
      setMessage(payload.message ?? "Attachment uploaded.");
      form.reset();
      router.refresh();
    } catch {
      setMessage(
        "The upload request could not reach the server. Check your connection and try again."
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      action="/api/support/tickets/attachments"
      aria-busy={pending}
      className="space-y-2"
      encType="multipart/form-data"
      method="post"
      onSubmit={submit}
    >
      <input name="ticketId" type="hidden" value={ticketId} />
      {isInternal && <input name="isInternal" type="hidden" value="on" />}
      <label
        className="block text-sm font-medium"
        htmlFor={`ticket-attachment-${ticketId}-${isInternal ? "internal" : "public"}`}
      >
        {isInternal ? "Add internal attachment" : "Attach a file"}
      </label>
      <input
        accept="application/pdf,image/jpeg,image/png"
        className="block min-h-11 w-full rounded-lg border border-zinc-300 bg-white p-2 text-sm text-zinc-700 file:mr-3 file:rounded-md file:border-0 file:bg-zinc-100 file:px-3 file:py-1.5 file:text-sm file:font-medium"
        id={`ticket-attachment-${ticketId}-${isInternal ? "internal" : "public"}`}
        name="attachment"
        required
        type="file"
      />
      <p className="text-xs text-zinc-500">
        PDF, JPEG, or PNG; maximum 5 MB.
      </p>
      <FormFeedback message={message} success={success} />
      <button
        className="min-h-10 rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Uploading..." : "Upload attachment"}
      </button>
    </form>
  );
}
