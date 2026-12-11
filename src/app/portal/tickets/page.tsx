import { Suspense } from "react";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClientProfile } from "@/lib/auth/guards";
import { isPhase5Enabled } from "@/lib/phase5/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  ticketCategoryLabels,
  ticketPriorityLabels,
  ticketStatusLabels,
} from "@/lib/support/tickets";
import { areTicketAttachmentsEnabled } from "@/lib/phase5/availability";
import { TicketAttachmentForm } from "@/components/ticket-attachment-form";
import { ClientTicketReplyForm, CreateTicketForm } from "./ticket-forms";

export const instant = false;

export const metadata = {
  title: "Support Tickets | Quozira Workspace",
};

export default function PortalTicketsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading tickets...</p>}>
      <PortalTicketsContent />
    </Suspense>
  );
}

async function PortalTicketsContent() {
  await io();
  const profile = await requireClientProfile();
  if (!isPhase5Enabled()) notFound();

  const supabase = await createSupabaseServerClient();
  const [ticketsResult, commentsResult, historyResult] = await Promise.all([
    supabase
      .from("tickets")
      .select(
        "id, subject, description, category, priority, status, created_at"
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("ticket_comments")
      .select("id, ticket_id, author_id, body, created_at")
      .eq("is_internal", false)
      .order("created_at"),
    supabase
      .from("ticket_status_history")
      .select("id, ticket_id, old_status, new_status, created_at")
      .order("created_at"),
  ]);

  if (ticketsResult.error) throw ticketsResult.error;
  if (commentsResult.error) throw commentsResult.error;
  if (historyResult.error) throw historyResult.error;

  const attachmentsByTicket = new Map<
    string,
    { id: string; original_filename: string; created_at: string }[]
  >();
  if (areTicketAttachmentsEnabled() && ticketsResult.data.length > 0) {
    const adminClient = createSupabaseAdminClient();
    const { data: attachments, error } = await adminClient
      .from("ticket_attachments")
      .select("id, ticket_id, original_filename, created_at")
      .in(
        "ticket_id",
        ticketsResult.data.map((ticket) => ticket.id)
      )
      .eq("is_internal", false)
      .order("created_at");

    if (error) throw error;
    for (const attachment of attachments) {
      const ticketAttachments =
        attachmentsByTicket.get(attachment.ticket_id) ?? [];
      ticketAttachments.push(attachment);
      attachmentsByTicket.set(attachment.ticket_id, ticketAttachments);
    }
  }

  const commentsByTicket = new Map<
    string,
    typeof commentsResult.data
  >();
  for (const comment of commentsResult.data) {
    const comments = commentsByTicket.get(comment.ticket_id) ?? [];
    comments.push(comment);
    commentsByTicket.set(comment.ticket_id, comments);
  }

  const historyByTicket = new Map<string, typeof historyResult.data>();
  for (const entry of historyResult.data) {
    const history = historyByTicket.get(entry.ticket_id) ?? [];
    history.push(entry);
    historyByTicket.set(entry.ticket_id, history);
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Client Portal"
        title="Support Tickets"
        description="Report an issue and keep the conversation and status updates for your company in one place."
      />

      <Card className="space-y-5">
        <div>
          <h2 className="text-lg font-semibold">Create a support ticket</h2>
          <p className="mt-1 text-sm leading-6 text-zinc-600">
            Your ticket starts as normal priority. The support team will review
            it and update its status.
          </p>
        </div>
        <CreateTicketForm />
      </Card>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Tickets for your company</h2>
        {ticketsResult.data.length === 0 ? (
          <EmptyState
            title="No support tickets yet"
            description="Tickets submitted by your company will appear here."
          />
        ) : (
          <ul className="space-y-4">
            {ticketsResult.data.map((ticket) => (
              <li key={ticket.id}>
                <Card className="space-y-5">
                  <header className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-semibold">
                          <Link
                            className="underline decoration-transparent underline-offset-4 hover:decoration-current"
                            href={`/portal/tickets/${ticket.id}`}
                          >
                            {ticket.subject}
                          </Link>
                        </h3>
                        <p className="mt-1 text-sm text-zinc-600">
                          {ticketCategoryLabels[ticket.category]} ·{" "}
                          {ticketPriorityLabels[ticket.priority]}
                        </p>
                      </div>
                      <StatusBadge status={ticketStatusLabels[ticket.status]} />
                    </div>
                    <time
                      className="block text-xs text-zinc-500"
                      dateTime={ticket.created_at}
                    >
                      Submitted {new Date(ticket.created_at).toLocaleString()}
                    </time>
                  </header>

                  <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-700">
                    {ticket.description}
                  </p>

                  {areTicketAttachmentsEnabled() && (
                    <section className="space-y-3">
                      <h4 className="text-sm font-semibold">Attachments</h4>
                      {(attachmentsByTicket.get(ticket.id)?.length ?? 0) === 0 ? (
                        <p className="text-sm text-zinc-600">
                          No attachments.
                        </p>
                      ) : (
                        <ul className="space-y-1">
                          {attachmentsByTicket.get(ticket.id)?.map(
                            (attachment) => (
                              <li key={attachment.id}>
                                <a
                                  className="text-sm font-medium text-blue-800 underline hover:text-blue-950"
                                  href={`/api/support/tickets/attachments/${attachment.id}`}
                                >
                                  {attachment.original_filename}
                                </a>
                              </li>
                            )
                          )}
                        </ul>
                      )}
                      <TicketAttachmentForm ticketId={ticket.id} />
                    </section>
                  )}

                  {(historyByTicket.get(ticket.id)?.length ?? 0) > 0 && (
                    <section aria-label={`Status history for ${ticket.subject}`}>
                      <h4 className="text-sm font-semibold">Status history</h4>
                      <ol className="mt-2 space-y-1">
                        {historyByTicket.get(ticket.id)?.map((entry) => (
                          <li
                            className="text-sm text-zinc-600"
                            key={entry.id}
                          >
                            {entry.old_status
                              ? `${ticketStatusLabels[entry.old_status]} → `
                              : "Created as "}
                            {ticketStatusLabels[entry.new_status]}
                            <time
                              className="ml-2 text-xs text-zinc-500"
                              dateTime={entry.created_at}
                            >
                              {new Date(entry.created_at).toLocaleString()}
                            </time>
                          </li>
                        ))}
                      </ol>
                    </section>
                  )}

                  <section aria-label={`Replies for ${ticket.subject}`}>
                    <h4 className="text-sm font-semibold">Replies</h4>
                    {(commentsByTicket.get(ticket.id)?.length ?? 0) === 0 ? (
                      <p className="mt-2 text-sm text-zinc-600">
                        No replies yet.
                      </p>
                    ) : (
                      <ol className="mt-2 space-y-3">
                        {commentsByTicket.get(ticket.id)?.map((comment) => (
                          <li
                            className="rounded-lg bg-zinc-50 p-3"
                            key={comment.id}
                          >
                            <div className="flex flex-wrap justify-between gap-2">
                              <p className="text-xs font-semibold text-zinc-700">
                                {comment.author_id === profile.id
                                  ? "You"
                                  : "Your company"}
                              </p>
                              <time
                                className="text-xs text-zinc-500"
                                dateTime={comment.created_at}
                              >
                                {new Date(comment.created_at).toLocaleString()}
                              </time>
                            </div>
                            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-zinc-700">
                              {comment.body}
                            </p>
                          </li>
                        ))}
                      </ol>
                    )}
                  </section>
                  <ClientTicketReplyForm ticketId={ticket.id} />
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
