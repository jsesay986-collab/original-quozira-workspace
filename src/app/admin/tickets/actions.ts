"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/auth/audit";
import { requireRole } from "@/lib/auth/guards";
import { isPhase5Enabled } from "@/lib/phase5/availability";
import {
  ticketCommentSchema,
  updateTicketSchema,
  type TicketFormField,
} from "@/lib/support/tickets";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type TicketStaffActionState = {
  errors?: Partial<Record<TicketFormField, string>>;
  message?: string;
  success?: boolean;
};

function getValidationErrors(
  issues: z.ZodIssue[]
): NonNullable<TicketStaffActionState["errors"]> {
  const errors: NonNullable<TicketStaffActionState["errors"]> = {};

  for (const issue of issues) {
    const field = issue.path[0];
    if (
      field === "ticketId" ||
      field === "status" ||
      field === "priority" ||
      field === "dueAt" ||
      field === "body" ||
      field === "assignedTo"
    ) {
      errors[field] ??= issue.message;
    }
  }

  return errors;
}

export async function updateTicket(
  _previousState: TicketStaffActionState,
  formData: FormData
): Promise<TicketStaffActionState> {
  if (!isPhase5Enabled()) {
    return { message: "Support tickets are not enabled in this environment." };
  }

  const actor = await requireRole([
    "super_admin",
    "admin",
    "manager",
    "employee",
  ]);
  const dueAtValue = formData.get("dueAt");
  const parsed = updateTicketSchema.safeParse({
    ticketId: formData.get("ticketId"),
    status: formData.get("status"),
    priority: formData.get("priority"),
    dueAt:
      typeof dueAtValue === "string" && dueAtValue.trim() !== ""
        ? dueAtValue
        : null,
    assignedTo: formData.has("assignedTo")
      ? formData.get("assignedTo") || null
      : undefined,
  });

  if (!parsed.success) {
    return { errors: getValidationErrors(parsed.error.issues) };
  }

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: lookupError } = await supabase
    .from("tickets")
    .select("id, client_id, status, priority, assigned_to, due_at")
    .eq("id", parsed.data.ticketId)
    .maybeSingle();

  if (lookupError) throw lookupError;
  if (!existing) return { message: "This ticket is unavailable." };

  const updates: {
    status: (typeof parsed.data)["status"];
    priority: (typeof parsed.data)["priority"];
    due_at: string | null;
    assigned_to?: string | null;
  } = {
    status: parsed.data.status,
    priority: parsed.data.priority,
    due_at: parsed.data.dueAt
      ? `${parsed.data.dueAt}T23:59:59.999Z`
      : null,
  };

  if (formData.has("assignedTo")) {
    if (actor.role !== "super_admin" && actor.role !== "admin") {
      return { message: "Only administrators can assign support tickets." };
    }

    const assignedTo = parsed.data.assignedTo ?? null;
    if (assignedTo !== existing.assigned_to && assignedTo) {
      const { data: assignment, error: assignmentError } = await supabase
        .from("staff_assignments")
        .select("employee_id, assignment_role")
        .eq("employee_id", assignedTo)
        .eq("client_id", existing.client_id)
        .is("revoked_at", null)
        .maybeSingle();

      if (assignmentError) throw assignmentError;
      if (!assignment) {
        return {
          message:
            "Choose active staff assigned to this client. The ticket was not changed.",
        };
      }

      const { data: assignee, error: assigneeError } = await supabase
        .from("profiles")
        .select("role, status")
        .eq("id", assignedTo)
        .maybeSingle();

      if (assigneeError) throw assigneeError;
      if (
        !assignee ||
        assignee.status !== "active" ||
        assignee.role !== assignment.assignment_role
      ) {
        return {
          message:
            "The selected staff profile is no longer active for this client.",
        };
      }
    }
    if (assignedTo !== existing.assigned_to) {
      updates.assigned_to = assignedTo;
    }
  }

  if (
    existing.status === parsed.data.status &&
    existing.priority === parsed.data.priority &&
    existing.due_at === updates.due_at &&
    (!formData.has("assignedTo") ||
      existing.assigned_to === (parsed.data.assignedTo ?? null))
  ) {
    return { message: "No ticket changes were made.", success: true };
  }

  let updateQuery = supabase
    .from("tickets")
    .update(updates)
    .eq("id", existing.id)
    .eq("status", existing.status)
    .eq("priority", existing.priority);
  updateQuery = existing.assigned_to
    ? updateQuery.eq("assigned_to", existing.assigned_to)
    : updateQuery.is("assigned_to", null);
  updateQuery = existing.due_at
    ? updateQuery.eq("due_at", existing.due_at)
    : updateQuery.is("due_at", null);
  const { data: updated, error: updateError } = await updateQuery
    .select("id, status, priority, assigned_to, due_at")
    .maybeSingle();

  if (updateError) throw updateError;
  if (!updated) {
    return {
      message: "This ticket changed while you were editing it. Reload and retry.",
    };
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "support_ticket.updated",
      entity_type: "ticket",
      entity_id: updated.id,
      old_data: {
        status: existing.status,
        priority: existing.priority,
        assigned_to: existing.assigned_to,
        due_at: existing.due_at,
      },
      new_data: {
        status: updated.status,
        priority: updated.priority,
        assigned_to: updated.assigned_to,
        due_at: updated.due_at,
      },
    },
    createSupabaseAdminClient()
  );

  revalidatePath("/admin/tickets");
  revalidatePath("/portal/tickets");
  revalidatePath("/admin");
  revalidatePath("/portal");
  return { message: "Ticket updated.", success: true };
}

export async function addStaffTicketComment(
  _previousState: TicketStaffActionState,
  formData: FormData
): Promise<TicketStaffActionState> {
  if (!isPhase5Enabled()) {
    return { message: "Support tickets are not enabled in this environment." };
  }

  const actor = await requireRole([
    "super_admin",
    "admin",
    "manager",
    "employee",
  ]);
  const parsed = ticketCommentSchema.safeParse({
    ticketId: formData.get("ticketId"),
    body: formData.get("body"),
  });

  if (!parsed.success) {
    return { errors: getValidationErrors(parsed.error.issues) };
  }

  const isInternal = formData.get("isInternal") === "on";
  const supabase = await createSupabaseServerClient();
  const { data: comment, error: commentError } = await supabase
    .from("ticket_comments")
    .insert({
      ticket_id: parsed.data.ticketId,
      author_id: actor.id,
      body: parsed.data.body,
      is_internal: isInternal,
    })
    .select("id, ticket_id, is_internal")
    .single();

  if (commentError) throw commentError;

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "support_ticket.reply_added",
      entity_type: "ticket_comment",
      entity_id: comment.id,
      new_data: {
        ticket_id: comment.ticket_id,
        is_internal: comment.is_internal,
      },
    },
    createSupabaseAdminClient()
  );

  revalidatePath("/admin/tickets");
  revalidatePath("/portal/tickets");
  return { message: "Your reply was sent.", success: true };
}
