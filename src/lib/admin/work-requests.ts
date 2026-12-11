import { z } from "zod";
import type {
  WorkPriority,
  WorkRequestStatus,
} from "@/lib/supabase/database.types";
import { projectFormValue } from "./projects";

export const workRequestStatuses = [
  "new",
  "reviewing",
  "accepted",
  "declined",
  "converted",
] as const satisfies readonly WorkRequestStatus[];

export const workRequestStatusLabels: Record<WorkRequestStatus, string> = {
  new: "New",
  reviewing: "Reviewing",
  accepted: "Accepted",
  declined: "Declined",
  converted: "Converted to project",
};

export const workRequestPriorities = [
  "low",
  "normal",
  "high",
  "urgent",
] as const satisfies readonly WorkPriority[];

export const workRequestPriorityLabels: Record<WorkPriority, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};

const requestFields = {
  title: z
    .string()
    .trim()
    .min(1, { error: "Enter a request title." })
    .max(200, { error: "Titles must be 200 characters or fewer." }),
  description: z
    .string()
    .trim()
    .min(1, { error: "Describe the work you need." })
    .max(8000, { error: "Descriptions must be 8,000 characters or fewer." }),
  serviceId: z.uuid().nullable(),
  priority: z.enum(workRequestPriorities),
};

export const createWorkRequestSchema = z.object(requestFields);

export const workRequestReviewSchema = z.object({
  requestId: z.uuid(),
  status: z.enum(["new", "reviewing", "accepted", "declined"]),
});

export const workRequestFormValue = {
  nullableUuid: projectFormValue.nullableUuid,
};

export function allowedWorkRequestStatuses(
  status: WorkRequestStatus
): Exclude<WorkRequestStatus, "converted">[] {
  switch (status) {
    case "new":
      return ["new", "reviewing", "accepted", "declined"];
    case "reviewing":
      return ["reviewing", "accepted", "declined"];
    case "accepted":
      return ["accepted", "declined"];
    case "declined":
      return ["declined", "reviewing"];
    case "converted":
      return [];
  }
}

export type WorkRequestFormField =
  | "title"
  | "description"
  | "serviceId"
  | "priority";
