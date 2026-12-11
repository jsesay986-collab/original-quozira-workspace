import { Suspense } from "react";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { TicketAttachmentForm } from "@/components/ticket-attachment-form";
import { requireRole } from "@/lib/auth/guards";
import {
  areTicketAttachmentsEnabled,
  isPhase5Enabled,
} from "@/lib/phase5/availability";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  ticketCategoryLabels,
  ticketPriorityLabels,
  ticketStatusLabels,
} from "@/lib/support/tickets";
import { StaffTicketReplyForm, TicketTriageForm } from "./ticket-forms";

export const instant = false;

export const metadata = {
  title: "Support Tickets | Quozira Workspace",
};

export default function AdminTicketsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading tickets...</p>}>
      <AdminTicketsContent />
    </Suspense>
  );
}

async function AdminTicketsContent() {
  await io();
  const actor = await requireRole([
    "super_admin",
    "admin",
    "manager",
    "employee",
  ]);
  if (!isPhase5Enabled()) notFound();

  const supabase = await createSupabaseServerClient();
  const [ticketsResult, clientsResult, commentsResult, historyResult] =
    await Promise.all([
      supabase
        .from("tickets")
        .select(
          "id, client_id, created_by, subject, description, category, priority, status, assigned_to, due_at, created_at"
        )
        .order("created_at", { ascending: false }),
      supabase.from("clients").select("id, company_name"),
      supabase
        .from("ticket_comments")
        .select("id, ticket_id, author_id, body, is_internal, created_at")
        .order("created_at"),
      supabase
        .from("ticket_status_history")
        .select("id, ticket_id, old_status, new_status, created_at")
        .order("created_at"),
    ]);

  if (ticketsResult.error) throw ticketsResult.error;
  if (clientsResult.error) throw clientsResult.error;
  if (commentsResult.error) throw commentsResult.error;
  if (historyResult.error) throw historyResult.error;

  const canAssignTickets =
    actor.role === "super_admin" || actor.role === "admin";
  const staffOptionsByClient = new Map<
    string,
    { id: string; label: string }[]
  >();

  if (canAssignTickets) {
    const assignmentsResult = await supabase
      .from("staff_assignments")
      .select("client_id, employee_id, assignment_role")
      .is("revoked_at", null);

    if (assignmentsResult.error) throw assignmentsResult.error;

    const staffIds = [...new Set(assignmentsResult.data.map(
      (assignment) => assignment.employee_id
    ))];
    if (staffIds.length > 0) {
      const profilesResult = await supabase
        .from("profiles")
        .select("id, full_name, role, status")
        .in("id", staffIds);

      if (profilesResult.error) throw profilesResult.error;
      const staffProfiles = new Map(
        profilesResult.data.map((profile) => [profile.id, profile])
      );

      for (const assignment of assignmentsResult.data) {
        const profile = staffProfiles.get(assignment.employee_id);
        if (
          !profile ||
          profile.status !== "active" ||
          profile.role !== assignment.assignment_role
        ) {
          continue;
        }

        const options = staffOptionsByClient.get(assignment.client_id) ?? [];
        options.push({
          id: profile.id,
          label: profile.full_name?.trim() || "Workspace staff",
        });
        staffOptionsByClient.set(assignment.client_id, options);
      }

      for (const options of staffOptionsByClient.values()) {
        options.sort((left, right) => left.label.localeCompare(right.label));
      }
    }
  }

  const clientNames = new Map(
    clientsResult.data.map((client) => [client.id, client.company_name])
  );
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

  const attachmentsByTicket = new Map<
    string,
    {
      id: string;
      original_filename: string;
      is_internal: boolean;
      created_at: string;
    }[]
  >();
  if (areTicketAttachmentsEnabled() && ticketsResult.data.length > 0) {
    const adminClient = createSupabaseAdminClient();
    const { data: attachments, error } = await adminClient
      .from("ticket_attachments")
      .select("id, ticket_id, original_filename, is_internal, created_at")
      .in(
        "ticket_id",
        ticketsResult.data.map((ticket) => ticket.id)
      )
      .order("created_at");

    if (error) throw error;
    for (const attachment of attachments) {
      const ticketAttachments =
        attachmentsByTicket.get(attachment.ticket_id) ?? [];
      ticketAttachments.push(attachment);
      attachmentsByTicket.set(attachment.ticket_id, ticketAttachments);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Workspace"
        title="Support Tickets"
        description="Review client issues, update priority and status, and keep internal notes separate from client replies."
      />

      {ticketsResult.data.length === 0 ? (
        <EmptyState
          title="No support tickets"
          description="Tickets visible to your account will appear here."
        />
      ) : (
        <ul className="space-y-4">
          {ticketsResult.data.map((ticket) => (
            <li key={ticket.id}>
              <Card className="space-y-5">
                <header className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                        {clientNames.get(ticket.client_id) ?? "Client"}
                      </p>
                      <h2 className="mt-1 text-lg font-semibold">
                        <Link
                          className="underline decoration-transparent underline-offset-4 hover:decoration-current"
                          href={`/admin/tickets/${ticket.id}`}
                        >
                          {ticket.subject}
                        </Link>
                      </h2>
                      <p className="mt-1 text-sm text-zinc-600">
                        {ticketCategoryLabels[ticket.category]}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={ticketStatusLabels[ticket.status]} />
                      <span className="text-sm text-zinc-600">
                        {ticketPriorityLabels[ticket.priority]} priority
                      </span>
                    </div>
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
                    <h3 className="text-sm font-semibold">Attachments</h3>
                    {(attachmentsByTicket.get(ticket.id)?.length ?? 0) === 0 ? (
                      <p className="text-sm text-zinc-600">No attachments.</p>
                    ) : (
                      <ul className="space-y-1">
                        {attachmentsByTicket.get(ticket.id)?.map(
                          (attachment) => (
                            <li
                              className="flex flex-wrap items-center gap-2"
                              key={attachment.id}
                            >
                              <a
                                className="text-sm font-medium text-blue-800 underline hover:text-blue-950"
                                href={`/api/support/tickets/attachments/${attachment.id}`}
                              >
                                {attachment.original_filename}
                              </a>
                              {attachment.is_internal && (
                                <StatusBadge status="Internal" />
                              )}
                            </li>
                          )
                        )}
                      </ul>
                    )}
                    <div className="grid gap-4 md:grid-cols-2">
                      <TicketAttachmentForm ticketId={ticket.id} />
                      <TicketAttachmentForm
                        isInternal
                        ticketId={ticket.id}
                      />
                    </div>
                  </section>
                )}

                {(historyByTicket.get(ticket.id)?.length ?? 0) > 0 && (
                  <section aria-label={`Status history for ${ticket.subject}`}>
                    <h3 className="text-sm font-semibold">Status history</h3>
                    <ol className="mt-2 space-y-1">
                      {historyByTicket.get(ticket.id)?.map((entry) => (
                        <li className="text-sm text-zinc-600" key={entry.id}>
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

                <section aria-label={`Conversation for ${ticket.subject}`}>
                  <h3 className="text-sm font-semibold">Conversation</h3>
                  {(commentsByTicket.get(ticket.id)?.length ?? 0) === 0 ? (
                    <p className="mt-2 text-sm text-zinc-600">No replies yet.</p>
                  ) : (
                    <ol className="mt-2 space-y-3">
                      {commentsByTicket.get(ticket.id)?.map((comment) => (
                        <li
                          className={`rounded-lg p-3 ${
                            comment.is_internal
                              ? "border border-amber-200 bg-amber-50"
                              : "bg-zinc-50"
                          }`}
                          key={comment.id}
                        >
                          <div className="flex flex-wrap justify-between gap-2">
                            <p className="text-xs font-semibold text-zinc-700">
                              {comment.is_internal
                                ? "Internal note"
                                : "Public reply"}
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

                <div className="space-y-4 border-t border-zinc-200 pt-4">
                  {(
                    actor.role !== "employee" ||
                    ticket.assigned_to === actor.id
                  ) && (
                    <TicketTriageForm
                      assignedTo={ticket.assigned_to}
                      assignmentOptions={
                        canAssignTickets
                          ? staffOptionsByClient.get(ticket.client_id) ?? []
                          : undefined
                      }
                      dueAt={ticket.due_at}
                      priority={ticket.priority}
                      status={ticket.status}
                      ticketId={ticket.id}
                    />
                  )}
                  <StaffTicketReplyForm ticketId={ticket.id} />
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
