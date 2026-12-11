import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { TicketAttachmentForm } from "@/components/ticket-attachment-form";
import { Card, PageHeader, StatusBadge } from "@/components/ui";
import { requireClientProfile } from "@/lib/auth/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  areTicketAttachmentsEnabled,
  isPhase5Enabled,
} from "@/lib/phase5/availability";
import {
  ticketCategoryLabels,
  ticketPriorityLabels,
  ticketStatusLabels,
} from "@/lib/support/tickets";
import { ClientTicketReplyForm } from "../ticket-forms";

export const instant = false;

export default async function PortalTicketDetailPage({
  params,
}: {
  params: Promise<{ ticketId: string }>;
}) {
  await io();
  const { ticketId } = await params;
  const parsedId = z.uuid().safeParse(ticketId);
  if (!parsedId.success) notFound();

  const profile = await requireClientProfile();
  if (!isPhase5Enabled()) notFound();
  const supabase = await createSupabaseServerClient();
  const { data: ticket, error: ticketError } = await supabase
    .from("tickets")
    .select("id, subject, description, category, priority, status, created_at")
    .eq("id", parsedId.data)
    .maybeSingle();

  if (ticketError) throw ticketError;
  if (!ticket) notFound();

  const [commentsResult, historyResult] = await Promise.all([
    supabase
      .from("ticket_comments")
      .select("id, author_id, body, created_at")
      .eq("ticket_id", ticket.id)
      .eq("is_internal", false)
      .order("created_at"),
    supabase
      .from("ticket_status_history")
      .select("id, old_status, new_status, created_at")
      .eq("ticket_id", ticket.id)
      .order("created_at"),
  ]);
  if (commentsResult.error) throw commentsResult.error;
  if (historyResult.error) throw historyResult.error;

  let attachments: {
    id: string;
    original_filename: string;
    created_at: string;
  }[] = [];
  if (areTicketAttachmentsEnabled()) {
    const adminClient = createSupabaseAdminClient();
    const { data, error } = await adminClient
      .from("ticket_attachments")
      .select("id, original_filename, created_at")
      .eq("ticket_id", ticket.id)
      .eq("is_internal", false)
      .order("created_at");
    if (error) throw error;
    attachments = data;
  }

  return (
    <div className="space-y-6">
      <Link
        className="inline-flex min-h-11 items-center text-sm font-medium text-zinc-700 underline"
        href="/portal/tickets"
      >
        Back to support tickets
      </Link>
      <PageHeader eyebrow="Support ticket" title={ticket.subject} />
      <Card className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={ticketStatusLabels[ticket.status]} />
          <span className="text-sm text-zinc-600">
            {ticketCategoryLabels[ticket.category]} ·{" "}
            {ticketPriorityLabels[ticket.priority]}
          </span>
          <time className="ml-auto text-xs text-zinc-500" dateTime={ticket.created_at}>
            {new Date(ticket.created_at).toLocaleString()}
          </time>
        </div>
        <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-700">
          {ticket.description}
        </p>
        <section>
          <h2 className="text-sm font-semibold">Status history</h2>
          <ol className="mt-2 space-y-1">
            {historyResult.data.map((entry) => (
              <li className="text-sm text-zinc-600" key={entry.id}>
                {entry.old_status
                  ? `${ticketStatusLabels[entry.old_status]} → `
                  : "Created as "}
                {ticketStatusLabels[entry.new_status]}
                <time className="ml-2 text-xs text-zinc-500" dateTime={entry.created_at}>
                  {new Date(entry.created_at).toLocaleString()}
                </time>
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h2 className="text-sm font-semibold">Replies</h2>
          {commentsResult.data.length === 0 ? (
            <p className="mt-2 text-sm text-zinc-600">No replies yet.</p>
          ) : (
            <ol className="mt-2 space-y-3">
              {commentsResult.data.map((comment) => (
                <li className="rounded-lg bg-zinc-50 p-3" key={comment.id}>
                  <p className="text-xs font-semibold text-zinc-700">
                    {comment.author_id === profile.id ? "You" : "Quozira Support"}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-zinc-700">
                    {comment.body}
                  </p>
                  <time className="mt-2 block text-xs text-zinc-500" dateTime={comment.created_at}>
                    {new Date(comment.created_at).toLocaleString()}
                  </time>
                </li>
              ))}
            </ol>
          )}
        </section>
        {areTicketAttachmentsEnabled() && (
          <section className="space-y-3">
            <h2 className="text-sm font-semibold">Attachments</h2>
            {attachments.length === 0 ? (
              <p className="text-sm text-zinc-600">No attachments.</p>
            ) : (
              <ul className="space-y-1">
                {attachments.map((attachment) => (
                  <li key={attachment.id}>
                    <a
                      className="text-sm font-medium text-blue-800 underline"
                      href={`/api/support/tickets/attachments/${attachment.id}`}
                    >
                      {attachment.original_filename}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <TicketAttachmentForm ticketId={ticket.id} />
          </section>
        )}
        <ClientTicketReplyForm ticketId={ticket.id} />
      </Card>
    </div>
  );
}
