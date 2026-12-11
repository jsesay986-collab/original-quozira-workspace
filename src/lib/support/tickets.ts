import { z } from "zod";
import type {
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from "@/lib/supabase/database.types";

export const ticketCategories = [
  "billing",
  "access",
  "technical",
  "service",
  "other",
] as const satisfies readonly TicketCategory[];

export const ticketCategoryLabels: Record<TicketCategory, string> = {
  billing: "Billing",
  access: "Account access",
  technical: "Technical issue",
  service: "Service question",
  other: "Other",
};

export const ticketPriorities = [
  "low",
  "normal",
  "high",
  "urgent",
] as const satisfies readonly TicketPriority[];

export const ticketPriorityLabels: Record<TicketPriority, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};

export const ticketStatuses = [
  "open",
  "in_progress",
  "waiting_on_client",
  "resolved",
  "closed",
] as const satisfies readonly TicketStatus[];

export const ticketStatusLabels: Record<TicketStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  waiting_on_client: "Waiting on client",
  resolved: "Resolved",
  closed: "Closed",
};

export function isTicketOverdue(
  dueAt: string | null,
  status: TicketStatus
): boolean {
  return (
    dueAt !== null &&
    !["resolved", "closed"].includes(status) &&
    new Date(dueAt).getTime() < Date.now()
  );
}

export const createTicketSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(1, { error: "Enter a subject." })
    .max(200, { error: "Subjects must be 200 characters or fewer." }),
  description: z
    .string()
    .trim()
    .min(1, { error: "Describe the issue." })
    .max(8000, { error: "Descriptions must be 8,000 characters or fewer." }),
  category: z.enum(ticketCategories),
});

export const ticketCommentSchema = z.object({
  ticketId: z.uuid(),
  body: z
    .string()
    .trim()
    .min(1, { error: "Enter a reply." })
    .max(8000, { error: "Replies must be 8,000 characters or fewer." }),
});

export const updateTicketSchema = z.object({
  ticketId: z.uuid(),
  status: z.enum(ticketStatuses),
  priority: z.enum(ticketPriorities),
  dueAt: z.iso.date().nullable(),
  assignedTo: z.uuid().nullable().optional(),
});

export type TicketFormField =
  | "subject"
  | "description"
  | "category"
  | "body"
  | "ticketId"
  | "status"
  | "priority"
  | "dueAt"
  | "assignedTo";
