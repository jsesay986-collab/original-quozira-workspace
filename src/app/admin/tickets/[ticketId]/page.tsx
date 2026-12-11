import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { TicketAttachmentForm } from "@/components/ticket-attachment-form";
import { Card, PageHeader, StatusBadge } from "@/components/ui";
import { requireRole } from "@/lib/auth/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  areTicketAttachmentsEnabled,
  isPhase5Enabled,
} from "@/lib/phase5/availability";
import {
  isTicketOverdue,
  ticketCategoryLabels,
  ticketPriorityLabels,
  ticketStatusLabels,
} from "@/lib/support/tickets";
import { StaffTicketReplyForm, TicketTriageForm } from "../ticket-forms";

export const instant = false;

export default async function AdminTicketDetailPage({
  params,
}: {
  params: Promise<{ ticketId: string }>;
}) {
  await io();
  const { ticketId } = await params;
  const parsedId = z.uuid().safeParse(ticketId);
  if (!parsedId.success) notFound();

  const actor = await requireRole([
    "super_admin",
    "admin",
    "manager",
    "employee",
  ]);
  if (!isPhase5Enabled()) notFound();
  const supabase = await createSupabaseServerClient();
  const { data: ticket, error: ticketError } = await supabase
    .from("tickets")
    .select(
      "id, client_id, created_by, subject, description, category, priority, status, assigned_to, created_at, due_at"
    )
    .eq("id", parsedId.data)
    .maybeSingle();

  if (ticketError) throw ticketError;
  if (!ticket) notFound();

  const [clientResult, commentsResult, historyResult] = await Promise.all([
    supabase
      .from("clients")
      .select("company_name")
      .eq("id", ticket.client_id)
      .maybeSingle(),
    supabase
      .from("ticket_comments")
      .select("id, author_id, body, is_internal, created_at")
      .eq("ticket_id", ticket.id)
      .order("created_at"),
    supabase
      .from("ticket_status_history")
      .select("id, old_status, new_status, created_at")
      .eq("ticket_id", ticket.id)
      .order("created_at"),
  ]);
  if (clientResult.error) throw clientResult.error;
  if (commentsResult.error) throw commentsResult.error;
  if (historyResult.error) throw historyResult.error;

  const canAssign =
    actor.role === "super_admin" || actor.role === "admin";
  let assignmentOptions: { id: string; label: string }[] | undefined;
  if (canAssign) {
    const assignmentsResult = await supabase
      .from("staff_assignments")
      .select("employee_id, assignment_role")
      .eq("client_id", ticket.client_id)
      .is("revoked_at", null);
    if (assignmentsResult.error) throw assignmentsResult.error;

    const staffIds = assignmentsResult.data.map(
      (assignment) => assignment.employee_id
    );
    if (staffIds.length > 0) {
      const profilesResult = await supabase
        .from("profiles")
        .select("id, full_name, role, status")
        .in("id", staffIds);
      if (profilesResult.error) throw profilesResult.error;
      const staffById = new Map(
        profilesResult.data.map((profile) => [profile.id, profile])
      );
      assignmentOptions = assignmentsResult.data.flatMap((assignment) => {
        const profile = staffById.get(assignment.employee_id);
        if (
          !profile ||
          profile.status !== "active" ||
          profile.role !== assignment.assignment_role
        ) {
          return [];
        }
        return [
          {
            id: profile.id,
            label: profile.full_name?.trim() || "Workspace staff",
          },
        ];
      });
    } else {
      assignmentOptions = [];
    }
  }

  let attachments: {
    id: string;
    original_filename: string;
    is_internal: boolean;
  }[] = [];
  if (areTicketAttachmentsEnabled()) {
    const adminClient = createSupabaseAdminClient();
    const { data, error } = await adminClient
      .from("ticket_attachments")
      .select("id, original_filename, is_internal")
      .eq("ticket_id", ticket.id)
      .order("created_at");
    if (error) throw error;
    attachments = data;
  }

  return (
    <div className="space-y-6">
      <Link
        className="inline-flex min-h-11 items-center text-sm font-medium text-zinc-700 underline"
        href="/admin/tickets"
      >
        Back to support tickets
      </Link>
      <PageHeader
        eyebrow={clientResult.data?.company_name ?? "Support ticket"}
        title={ticket.subject}
      />
      <Card className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={ticketStatusLabels[ticket.status]} />
          {isTicketOverdue(ticket.due_at, ticket.status) && (
            <StatusBadge status="SLA overdue" />
          )}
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
          <h2 className="text-sm font-semibold">Conversation</h2>
          {commentsResult.data.length === 0 ? (
            <p className="mt-2 text-sm text-zinc-600">No replies or internal notes.</p>
          ) : (
            <ol className="mt-2 space-y-3">
              {commentsResult.data.map((comment) => (
                <li
                  className={`rounded-lg p-3 ${
                    comment.is_internal
                      ? "border border-amber-200 bg-amber-50"
                      : "bg-zinc-50"
                  }`}
                  key={comment.id}
                >
                  <p className="text-xs font-semibold text-zinc-700">
                    {comment.is_internal
                      ? "Internal note"
                      : comment.author_id === ticket.created_by
                        ? "Client"
                        : "Quozira team"}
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
                  <li className="flex items-center gap-2" key={attachment.id}>
                    <a
                      className="text-sm font-medium text-blue-800 underline"
                      href={`/api/support/tickets/attachments/${attachment.id}`}
                    >
                      {attachment.original_filename}
                    </a>
                    {attachment.is_internal && (
                      <StatusBadge status="Internal" />
                    )}
                  </li>
                ))}
              </ul>
            )}
            <div className="grid gap-4 md:grid-cols-2">
              <TicketAttachmentForm ticketId={ticket.id} />
              <TicketAttachmentForm isInternal ticketId={ticket.id} />
            </div>
          </section>
        )}
        <div className="space-y-4 border-t border-zinc-200 pt-4">
          {actor.role !== "employee" || ticket.assigned_to === actor.id ? (
            <TicketTriageForm
              assignedTo={ticket.assigned_to}
              assignmentOptions={assignmentOptions}
              priority={ticket.priority}
              status={ticket.status}
              dueAt={ticket.due_at}
              ticketId={ticket.id}
            />
          ) : null}
          <StaffTicketReplyForm ticketId={ticket.id} />
        </div>
      </Card>
    </div>
  );
}
