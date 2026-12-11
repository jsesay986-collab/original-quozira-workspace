"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/auth/audit";
import { requireClientProfile } from "@/lib/auth/guards";
import { isPhase5Enabled } from "@/lib/phase5/availability";
import {
  createTicketSchema,
  ticketCommentSchema,
  type TicketFormField,
} from "@/lib/support/tickets";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type TicketActionState = {
  errors?: Partial<Record<TicketFormField, string>>;
  message?: string;
  success?: boolean;
};

function getValidationErrors(
  issues: z.ZodIssue[]
): NonNullable<TicketActionState["errors"]> {
  const errors: NonNullable<TicketActionState["errors"]> = {};

  for (const issue of issues) {
    const field = issue.path[0];
    if (
      field === "subject" ||
      field === "description" ||
      field === "category" ||
      field === "body"
    ) {
      errors[field] ??= issue.message;
    }
  }

  return errors;
}

export async function createTicket(
  _previousState: TicketActionState,
  formData: FormData
): Promise<TicketActionState> {
  if (!isPhase5Enabled()) {
    return { message: "Support tickets are not enabled in this environment." };
  }

  const profile = await requireClientProfile();
  const parsed = createTicketSchema.safeParse({
    subject: formData.get("subject"),
    description: formData.get("description"),
    category: formData.get("category"),
  });

  if (!parsed.success) {
    return { errors: getValidationErrors(parsed.error.issues) };
  }

  const supabase = await createSupabaseServerClient();
  const { data: membership, error: membershipError } = await supabase
    .from("client_users")
    .select("client_id")
    .eq("user_id", profile.id)
    .maybeSingle();

  if (membershipError) throw membershipError;
  if (!membership) {
    return {
      message: "Your company link is unavailable. No ticket was created.",
    };
  }

  const { data: ticket, error: createError } = await supabase
    .from("tickets")
    .insert({
      client_id: membership.client_id,
      created_by: profile.id,
      subject: parsed.data.subject,
      description: parsed.data.description,
      category: parsed.data.category,
    })
    .select("id, client_id, category, priority, status")
    .single();

  if (createError) throw createError;

  await recordAuditEvent(
    supabase,
    {
      actor_id: profile.id,
      action: "support_ticket.created",
      entity_type: "ticket",
      entity_id: ticket.id,
      new_data: {
        client_id: ticket.client_id,
        category: ticket.category,
        priority: ticket.priority,
        status: ticket.status,
      },
    },
    createSupabaseAdminClient()
  );

  revalidatePath("/portal/tickets");
  revalidatePath("/portal");
  revalidatePath("/admin/tickets");
  revalidatePath("/admin");
  return { message: "Your support ticket was submitted.", success: true };
}

export async function replyToTicket(
  _previousState: TicketActionState,
  formData: FormData
): Promise<TicketActionState> {
  if (!isPhase5Enabled()) {
    return { message: "Support tickets are not enabled in this environment." };
  }

  const profile = await requireClientProfile();
  const parsed = ticketCommentSchema.safeParse({
    ticketId: formData.get("ticketId"),
    body: formData.get("body"),
  });

  if (!parsed.success) {
    return { errors: getValidationErrors(parsed.error.issues) };
  }

  const supabase = await createSupabaseServerClient();
  const { data: comment, error: commentError } = await supabase
    .from("ticket_comments")
    .insert({
      ticket_id: parsed.data.ticketId,
      author_id: profile.id,
      body: parsed.data.body,
      is_internal: false,
    })
    .select("id, ticket_id")
    .single();

  if (commentError) throw commentError;

  await recordAuditEvent(
    supabase,
    {
      actor_id: profile.id,
      action: "support_ticket.reply_added",
      entity_type: "ticket_comment",
      entity_id: comment.id,
      new_data: { ticket_id: comment.ticket_id, is_internal: false },
    },
    createSupabaseAdminClient()
  );

  revalidatePath("/portal/tickets");
  revalidatePath("/admin/tickets");
  return { message: "Your reply was sent.", success: true };
}
