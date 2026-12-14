"use client";

import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import {
  projectStatuses,
  projectStatusLabels,
  taskStatuses,
  taskStatusLabels,
  workPriorities,
  workPriorityLabels,
  type ProjectFormField,
  type TaskFormField,
} from "@/lib/admin/projects";
import type {
  ProjectStatus,
  TaskStatus,
  WorkPriority,
} from "@/lib/supabase/database.types";
import {
  addProjectMember,
  createProject,
  createTask,
  endProjectMember,
  updateProject,
  updateTask,
  createProjectMilestone,
  createTaskChecklistItem,
  toggleTaskChecklistItem,
  createTaskDependency,
  createTaskComment,
  type ProjectActionState,
  type ProjectMemberActionState,
  type TaskActionState,
  type ProjectExtensionActionState,
} from "./actions";

type ClientOption = { id: string; companyName: string };
type StaffOption = {
  id: string;
  fullName: string | null;
  role: "manager" | "employee";
  jobTitle: string | null;
};
type ProjectRecord = {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  managerId: string | null;
  startDate: string | null;
  dueDate: string | null;
  clientVisible: boolean;
  progressPercent: number;
  projectCode: string | null;
  budgetTotal: number | null;
  revenueExpected: number | null;
  costIncurred: number;
};
type TaskRecord = {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: WorkPriority;
  assigneeId: string | null;
  dueDate: string | null;
  clientVisible: boolean;
  recurrenceRule: "daily" | "weekly" | "monthly" | null;
  recurrenceEndDate: string | null;
};
type ProjectMemberRecord = {
  id: string;
  userId: string;
  endedAt: string | null;
};

const initialProjectState: ProjectActionState = {};
const initialTaskState: TaskActionState = {};
const initialMemberState: ProjectMemberActionState = {};

export function ProjectForm({
  clients = [],
  project,
  staff = [],
}: {
  clients?: ClientOption[];
  project?: ProjectRecord;
  staff?: StaffOption[];
}) {
  const [state, action, pending] = useActionState(
    project ? updateProject : createProject,
    initialProjectState
  );
  const prefix = project ? `project-${project.id}` : "new-project";
  const managers = staff.filter((person) => person.role === "manager");
  const currentManagerIsUnavailable =
    project?.managerId !== null &&
    project?.managerId !== undefined &&
    !managers.some((manager) => manager.id === project.managerId);

  return (
    <form action={action} aria-busy={pending} className="space-y-5">
      {project ? (
        <input name="projectId" type="hidden" value={project.id} />
      ) : (
        <SelectField
          error={state.errors?.clientId}
          id={`${prefix}-client`}
          label="Client company"
          name="clientId"
          options={clients.map((client) => ({
            id: client.id,
            label: client.companyName,
          }))}
          required
        />
      )}

      <div className="grid gap-5 md:grid-cols-2">
        <TextField
          error={state.errors?.name}
          id={`${prefix}-name`}
          label="Project name"
          maxLength={200}
          name="name"
          required
          defaultValue={project?.name ?? ""}
        />
        <SelectField
          error={state.errors?.status}
          id={`${prefix}-status`}
          label="Status"
          name="status"
          options={projectStatuses.map((status) => ({
            id: status,
            label: projectStatusLabels[status],
          }))}
          defaultValue={project?.status ?? "planned"}
          required
        />
        {project && (
          <SelectField
            error={state.errors?.managerId}
            id={`${prefix}-manager`}
            label="Project manager"
            name="managerId"
            options={[
              { id: "", label: "No project manager" },
              ...(currentManagerIsUnavailable && project?.managerId
                ? [
                    {
                      id: project.managerId,
                      label: "Current manager (existing assignment)",
                    },
                  ]
                : []),
              ...managers.map((manager) => ({
                id: manager.id,
                label: staffLabel(manager),
              })),
            ]}
            defaultValue={project.managerId ?? ""}
          />
        )}
        <TextField
          error={state.errors?.progressPercent}
          id={`${prefix}-progress`}
          label="Progress (%)"
          max="100"
          min="0"
          name="progressPercent"
          required
          step="1"
          defaultValue={String(project?.progressPercent ?? 0)}
          type="number"
        />
        {project && (
          <TextField
            id={`${prefix}-code`}
            label="Project code"
            maxLength={50}
            name="projectCode"
            defaultValue={project.projectCode ?? ""}
          />
        )}
        {project && (
          <TextField
            id={`${prefix}-budget`}
            label="Budget total"
            min="0"
            name="budgetTotal"
            step="0.01"
            type="number"
            defaultValue={project.budgetTotal === null ? "" : String(project.budgetTotal)}
          />
        )}
        {project && (
          <TextField
            id={`${prefix}-revenue`}
            label="Revenue expected"
            min="0"
            name="revenueExpected"
            step="0.01"
            type="number"
            defaultValue={project.revenueExpected === null ? "" : String(project.revenueExpected)}
          />
        )}
        {project && (
          <TextField
            id={`${prefix}-cost`}
            label="Cost incurred"
            min="0"
            name="costIncurred"
            step="0.01"
            type="number"
            defaultValue={String(project.costIncurred)}
          />
        )}
        <TextField
          error={state.errors?.startDate}
          id={`${prefix}-start`}
          label="Start date (optional)"
          name="startDate"
          type="date"
          defaultValue={project?.startDate ?? ""}
        />
        <TextField
          error={state.errors?.dueDate}
          id={`${prefix}-due`}
          label="Due date (optional)"
          name="dueDate"
          type="date"
          defaultValue={project?.dueDate ?? ""}
        />
      </div>

      <TextAreaField
        error={state.errors?.description}
        id={`${prefix}-description`}
        label="Project description"
        maxLength={8000}
        name="description"
        defaultValue={project?.description ?? ""}
      />

      <label className="flex min-h-11 items-center gap-2 text-sm text-zinc-700">
        <input
          className="size-4"
          defaultChecked={project?.clientVisible ?? false}
          name="clientVisible"
          type="checkbox"
        />
        Show this project in the client portal
      </label>

      <FormFeedback message={state.message} success={state.success} />
      <button
        className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        <span aria-live="polite">
          {pending
            ? project
              ? "Saving project..."
              : "Creating project..."
            : project
              ? "Save project"
              : "Create project"}
        </span>
      </button>
    </form>
  );
}

export function ProjectMemberForm({
  projectId,
  staff,
}: {
  projectId: string;
  staff: StaffOption[];
}) {
  const [state, action, pending] = useActionState(
    addProjectMember,
    initialMemberState
  );
  const [managerStaff, employeeStaff] = [
    staff.filter((person) => person.role === "manager"),
    staff.filter((person) => person.role === "employee"),
  ];

  return (
    <form action={action} aria-busy={pending} className="space-y-3">
      <input name="projectId" type="hidden" value={projectId} />
      <SelectField
        id={`project-${projectId}-new-member`}
        label="Add assigned staff member"
        name="userId"
        options={[
          ...managerStaff.map((person) => ({
            id: person.id,
            label: `Manager · ${staffLabel(person)}`,
          })),
          ...employeeStaff.map((person) => ({
            id: person.id,
            label: `Employee · ${staffLabel(person)}`,
          })),
        ]}
        required
      />
      <FormFeedback message={state.message} success={state.success} />
      <button
        className="min-h-11 rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Saving membership..." : "Add to project"}
      </button>
    </form>
  );
}

export function ProjectMemberEndForm({
  member,
}: {
  member: ProjectMemberRecord;
}) {
  const [state, action, pending] = useActionState(
    endProjectMember,
    initialMemberState
  );

  return (
    <form action={action} className="space-y-2">
      <input name="memberId" type="hidden" value={member.id} />
      <FormFeedback message={state.message} success={state.success} />
      {member.endedAt === null && (
        <button
          className="min-h-10 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={pending}
          type="submit"
        >
          {pending ? "Ending..." : "End membership"}
        </button>
      )}
    </form>
  );
}

export function MilestoneForm({ projectId }: { projectId: string }) {
  const [state, action, pending] = useActionState(
    createProjectMilestone,
    {} as ProjectExtensionActionState
  );

  return (
    <form action={action} className="space-y-3">
      <input name="projectId" type="hidden" value={projectId} />
      <TextField
        id={`milestone-${projectId}-name`}
        label="Milestone name"
        name="name"
        maxLength={200}
        required
        defaultValue=""
      />
      <TextField
        id={`milestone-${projectId}-due`}
        label="Due date"
        name="dueDate"
        type="date"
        defaultValue=""
      />
      <TextAreaField
        id={`milestone-${projectId}-description`}
        label="Description"
        name="description"
        maxLength={8000}
        defaultValue=""
      />
      <FormFeedback message={state.message} success={state.success} />
      <button
        className="min-h-10 rounded-lg border border-zinc-300 px-4 text-sm font-medium"
        disabled={pending}
        type="submit"
      >
        {pending ? "Adding..." : "Add milestone"}
      </button>
    </form>
  );
}

export function TaskChecklistForm({
  taskId,
  projectId,
}: {
  taskId: string;
  projectId: string;
}) {
  const [state, action, pending] = useActionState(
    createTaskChecklistItem,
    {} as ProjectExtensionActionState
  );
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <input name="taskId" type="hidden" value={taskId} />
      <input name="projectId" type="hidden" value={projectId} />
      <TextField
        id={`checklist-${taskId}-title`}
        label="Checklist item"
        name="title"
        maxLength={200}
        required
        defaultValue=""
      />
      <FormFeedback message={state.message} success={state.success} />
      <button
        className="min-h-10 rounded-lg border border-zinc-300 px-4 text-sm font-medium"
        disabled={pending}
        type="submit"
      >
        {pending ? "Adding..." : "Add"}
      </button>
    </form>
  );
}

export function TaskChecklistToggleForm({
  itemId,
  projectId,
  title,
  completed,
}: {
  itemId: string;
  projectId: string;
  title: string;
  completed: boolean;
}) {
  const [state, action, pending] = useActionState(
    toggleTaskChecklistItem,
    {} as ProjectExtensionActionState
  );
  return (
    <form action={action} className="flex items-center gap-2">
      <input name="itemId" type="hidden" value={itemId} />
      <input name="projectId" type="hidden" value={projectId} />
      <input
        aria-label={title}
        name="completed"
        type="checkbox"
        defaultChecked={completed}
        disabled={pending}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
      />
      <span className="text-sm">{title}</span>
      {state.message && (
        <span className="text-xs text-zinc-500" role="status">
          {state.message}
        </span>
      )}
    </form>
  );
}

export function TaskDependencyForm({
  projectId,
  taskId,
  tasks,
}: {
  projectId: string;
  taskId: string;
  tasks: Array<{ id: string; title: string }>;
}) {
  const [state, action, pending] = useActionState(
    createTaskDependency,
    {} as ProjectExtensionActionState
  );
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <input name="projectId" type="hidden" value={projectId} />
      <input name="taskId" type="hidden" value={taskId} />
      <SelectField
        id={`dependency-${taskId}`}
        label="Depends on"
        name="dependsOnTaskId"
        options={tasks
          .filter((task) => task.id !== taskId)
          .map((task) => ({ id: task.id, label: task.title }))}
      />
      <FormFeedback message={state.message} success={state.success} />
      <button
        className="min-h-10 rounded-lg border border-zinc-300 px-4 text-sm font-medium"
        disabled={pending}
        type="submit"
      >
        {pending ? "Adding..." : "Add dependency"}
      </button>
    </form>
  );
}

export function TaskCommentForm({
  projectId,
  taskId,
}: {
  projectId: string;
  taskId: string;
}) {
  const [state, action, pending] = useActionState(
    createTaskComment,
    {} as ProjectExtensionActionState
  );
  return (
    <form action={action} className="space-y-3">
      <input name="projectId" type="hidden" value={projectId} />
      <input name="taskId" type="hidden" value={taskId} />
      <TextAreaField
        id={`comment-${taskId}-body`}
        label="Comment"
        name="body"
        maxLength={8000}
        defaultValue=""
      />
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input name="clientVisible" type="checkbox" />
        Visible to the client
      </label>
      <FormFeedback message={state.message} success={state.success} />
      <button
        className="min-h-10 rounded-lg border border-zinc-300 px-4 text-sm font-medium"
        disabled={pending}
        type="submit"
      >
        {pending ? "Adding..." : "Add comment"}
      </button>
    </form>
  );
}

export function TaskForm({
  members,
  projectId,
  task,
}: {
  members: StaffOption[];
  projectId: string;
  task?: TaskRecord;
}) {
  const [state, action, pending] = useActionState(
    task ? updateTask : createTask,
    initialTaskState
  );
  const prefix = task ? `task-${task.id}` : `new-task-${projectId}`;

  return (
    <form action={action} aria-busy={pending} className="space-y-5">
      {task ? (
        <input name="taskId" type="hidden" value={task.id} />
      ) : (
        <input name="projectId" type="hidden" value={projectId} />
      )}
      <div className="grid gap-5 md:grid-cols-2">
        <TextField
          error={state.errors?.title}
          id={`${prefix}-title`}
          label="Task title"
          maxLength={200}
          name="title"
          required
          defaultValue={task?.title ?? ""}
        />
        <SelectField
          error={state.errors?.status}
          id={`${prefix}-status`}
          label="Status"
          name="status"
          options={taskStatuses.map((status) => ({
            id: status,
            label: taskStatusLabels[status],
          }))}
          defaultValue={task?.status ?? "todo"}
          required
        />
        <SelectField
          error={state.errors?.priority}
          id={`${prefix}-priority`}
          label="Priority"
          name="priority"
          options={workPriorities.map((priority) => ({
            id: priority,
            label: workPriorityLabels[priority],
          }))}
          defaultValue={task?.priority ?? "normal"}
          required
        />
        <SelectField
          error={state.errors?.assigneeId}
          id={`${prefix}-assignee`}
          label="Assignee (optional)"
          name="assigneeId"
          options={[
            { id: "", label: "Unassigned" },
            ...members.map((member) => ({
              id: member.id,
              label: staffLabel(member),
            })),
          ]}
          defaultValue={task?.assigneeId ?? ""}
        />
        <TextField
          error={state.errors?.dueDate}
          id={`${prefix}-due`}
          label="Due date (optional)"
          name="dueDate"
          type="date"
          defaultValue={task?.dueDate ?? ""}
        />
        <SelectField
          id={`${prefix}-recurrence`}
          label="Recurrence"
          name="recurrenceRule"
          options={[
            { id: "daily", label: "Daily" },
            { id: "weekly", label: "Weekly" },
            { id: "monthly", label: "Monthly" },
          ]}
          defaultValue={task?.recurrenceRule ?? ""}
        />
        <TextField
          id={`${prefix}-recurrence-end`}
          label="Recurrence end date"
          name="recurrenceEndDate"
          type="date"
          defaultValue={task?.recurrenceEndDate ?? ""}
        />
      </div>

      <TextAreaField
        error={state.errors?.description}
        id={`${prefix}-description`}
        label="Task description"
        maxLength={8000}
        name="description"
        defaultValue={task?.description ?? ""}
      />

      <div className="flex items-start gap-3">
        <input
          aria-describedby={
            state.errors?.clientVisible
              ? `${prefix}-visible-error`
              : `${prefix}-visible-hint`
          }
          aria-invalid={Boolean(state.errors?.clientVisible)}
          className="mt-1 size-5 rounded border-zinc-300 text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          defaultChecked={task?.clientVisible ?? false}
          id={`${prefix}-visible`}
          name="clientVisible"
          type="checkbox"
        />
        <div>
          <label className="text-sm font-medium" htmlFor={`${prefix}-visible`}>
            Show this task to the client
          </label>
          <p className="text-xs text-zinc-500" id={`${prefix}-visible-hint`}>
            When enabled, the client can see the task title, description,
            status, priority, and due date.
          </p>
        </div>
        {state.errors?.clientVisible && (
          <p className="text-sm text-red-700" id={`${prefix}-visible-error`}>
            {state.errors.clientVisible}
          </p>
        )}
      </div>

      <FormFeedback message={state.message} success={state.success} />
      <button
        className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        <span aria-live="polite">
          {pending
            ? task
              ? "Saving task..."
              : "Creating task..."
            : task
              ? "Save task"
              : "Create task"}
        </span>
      </button>
    </form>
  );
}

function staffLabel(person: StaffOption) {
  return (
    person.fullName ??
    person.jobTitle ??
    `${person.role === "manager" ? "Manager" : "Employee"} ${person.id.slice(0, 8)}`
  );
}

function SelectField({
  defaultValue,
  error,
  id,
  label,
  name,
  options,
  required = false,
}: {
  defaultValue?: string;
  error?: string;
  id: string;
  label: string;
  name:
    | "clientId"
    | "status"
    | "managerId"
    | "userId"
    | "priority"
    | "assigneeId"
    | "recurrenceRule"
    | "dependsOnTaskId";
  options: { id: string; label: string }[];
  required?: boolean;
}) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <select
        aria-describedby={error ? `${id}-error` : undefined}
        aria-invalid={Boolean(error)}
        className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
        defaultValue={defaultValue ?? ""}
        id={id}
        name={name}
        required={required}
      >
        <option value="">
          {required ? "Choose an option" : "None"}
        </option>
        {options.map((option) => (
          <option key={option.id || "none"} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <p className="text-sm text-red-700" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}

function TextField({
  defaultValue,
  error,
  id,
  label,
  max,
  maxLength,
  min,
  name,
  required = false,
  step,
  type = "text",
}: {
  defaultValue: string;
  error?: string;
  id: string;
  label: string;
  max?: string;
  maxLength?: number;
  min?: string;
  name: ProjectFormField | TaskFormField;
  required?: boolean;
  step?: string;
  type?: "text" | "number" | "date";
}) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <input
        aria-describedby={error ? `${id}-error` : undefined}
        aria-invalid={Boolean(error)}
        className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
        defaultValue={defaultValue}
        id={id}
        max={max}
        maxLength={maxLength}
        min={min}
        name={name}
        required={required}
        step={step}
        type={type}
      />
      {error && (
        <p className="text-sm text-red-700" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}

function TextAreaField({
  defaultValue,
  error,
  id,
  label,
  maxLength,
  name,
}: {
  defaultValue: string;
  error?: string;
  id: string;
  label: string;
  maxLength: number;
  name: "description" | "body";
}) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <textarea
        aria-describedby={error ? `${id}-error` : undefined}
        aria-invalid={Boolean(error)}
        className="min-h-24 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
        defaultValue={defaultValue}
        id={id}
        maxLength={maxLength}
        name={name}
        rows={3}
      />
      {error && (
        <p className="text-sm text-red-700" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}
