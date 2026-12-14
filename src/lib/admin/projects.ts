import { z } from "zod";
import type {
  ProjectStatus,
  TaskStatus,
  WorkPriority,
} from "@/lib/supabase/database.types";

const nullableUuid = (value: FormDataEntryValue | null) =>
  typeof value === "string" && value.trim() !== "" ? value : null;

const nullableDate = (value: FormDataEntryValue | null) =>
  typeof value === "string" && value.trim() !== "" ? value : null;

const projectFields = {
  name: z
    .string()
    .trim()
    .min(1, { error: "Enter a project name." })
    .max(200, { error: "Project names must be 200 characters or fewer." }),
  description: z
    .string()
    .trim()
    .max(8000, { error: "Descriptions must be 8,000 characters or fewer." }),
  status: z.enum([
    "planned",
    "active",
    "on_hold",
    "completed",
    "cancelled",
  ]),
  managerId: z.uuid().nullable(),
  startDate: z.iso.date().nullable(),
  dueDate: z.iso.date().nullable(),
  clientVisible: z.boolean(),
  progressPercent: z
    .string()
    .regex(/^(?:100|[1-9]?\d)$/, {
      error: "Progress must be a whole number from 0 to 100.",
    })
    .transform(Number),
  projectCode: z
    .string()
    .trim()
    .max(50, { error: "Project codes must be 50 characters or fewer." })
    .transform((value) => value || null)
    .nullable(),
  budgetTotal: z
    .string()
    .trim()
    .optional()
    .transform((value) => value ? Number(value) : null)
    .refine((value) => value === null || (Number.isFinite(value) && value >= 0), {
      error: "Budget must be a non-negative number.",
    }),
  revenueExpected: z
    .string()
    .trim()
    .optional()
    .transform((value) => value ? Number(value) : null)
    .refine((value) => value === null || (Number.isFinite(value) && value >= 0), {
      error: "Revenue must be a non-negative number.",
    }),
  costIncurred: z
    .string()
    .trim()
    .optional()
    .transform((value) => value ? Number(value) : 0)
    .refine((value) => Number.isFinite(value) && value >= 0, {
      error: "Cost must be a non-negative number.",
    }),
};

function projectDateRangeIsValid(values: {
  startDate: string | null;
  dueDate: string | null;
}) {
  return (
    values.startDate === null ||
    values.dueDate === null ||
    values.dueDate >= values.startDate
  );
}

export const createProjectSchema = z
  .object({
    clientId: z.uuid(),
    ...projectFields,
  })
  .refine(projectDateRangeIsValid, {
    error: "The due date must be on or after the start date.",
    path: ["dueDate"],
  });

export const updateProjectSchema = z
  .object({
    projectId: z.uuid(),
    ...projectFields,
  })
  .refine(projectDateRangeIsValid, {
    error: "The due date must be on or after the start date.",
    path: ["dueDate"],
  });

const taskFields = {
  title: z
    .string()
    .trim()
    .min(1, { error: "Enter a task title." })
    .max(200, { error: "Task titles must be 200 characters or fewer." }),
  description: z
    .string()
    .trim()
    .max(8000, { error: "Descriptions must be 8,000 characters or fewer." }),
  status: z.enum(["todo", "in_progress", "in_review", "done"]),
  priority: z.enum(["low", "normal", "high", "urgent"]),
  assigneeId: z.uuid().nullable(),
  dueDate: z.iso.date().nullable(),
  clientVisible: z.boolean(),
  recurrenceRule: z.enum(["daily", "weekly", "monthly"]).nullable(),
  recurrenceEndDate: z.iso.date().nullable(),
};

export const createTaskSchema = z.object({
  projectId: z.uuid(),
  ...taskFields,
});

export const updateTaskSchema = z.object({
  taskId: z.uuid(),
  ...taskFields,
});

export const projectStatuses = [
  "planned",
  "active",
  "on_hold",
  "completed",
  "cancelled",
] as const satisfies readonly ProjectStatus[];

export const projectStatusLabels: Record<ProjectStatus, string> = {
  planned: "Planned",
  active: "Active",
  on_hold: "On hold",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const taskStatuses = [
  "todo",
  "in_progress",
  "in_review",
  "done",
] as const satisfies readonly TaskStatus[];

export const taskStatusLabels: Record<TaskStatus, string> = {
  todo: "To do",
  in_progress: "In progress",
  in_review: "In review",
  done: "Done",
};

export const workPriorities = [
  "low",
  "normal",
  "high",
  "urgent",
] as const satisfies readonly WorkPriority[];

export const workPriorityLabels: Record<WorkPriority, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};

export const projectFormValue = {
  nullableDate,
  nullableUuid,
};

export type ProjectFormField =
  | "clientId"
  | "name"
  | "description"
  | "status"
  | "managerId"
  | "startDate"
  | "dueDate"
  | "clientVisible"
  | "progressPercent"
  | "projectCode"
  | "budgetTotal"
  | "revenueExpected"
  | "costIncurred";

export type TaskFormField =
  | "title"
  | "description"
  | "status"
  | "priority"
  | "assigneeId"
  | "dueDate"
  | "clientVisible"
  | "recurrenceRule"
  | "recurrenceEndDate"
  | "title"
  | "body"
  | "dependsOnTaskId";
