"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/auth/audit";
import { requireRole } from "@/lib/auth/guards";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import {
  createProjectSchema,
  createTaskSchema,
  projectFormValue,
  updateProjectSchema,
  updateTaskSchema,
  type ProjectFormField,
  type TaskFormField,
} from "@/lib/admin/projects";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ProjectActionState = {
  errors?: Partial<Record<ProjectFormField, string>>;
  message?: string;
  success?: boolean;
};

export type TaskActionState = {
  errors?: Partial<Record<TaskFormField, string>>;
  message?: string;
  success?: boolean;
};

export type ProjectMemberActionState = {
  message?: string;
  success?: boolean;
};

export type ProjectExtensionActionState = {
  message?: string;
  success?: boolean;
};

function getProjectErrors(
  issues: z.ZodIssue[]
): NonNullable<ProjectActionState["errors"]> {
  const errors: NonNullable<ProjectActionState["errors"]> = {};
  const fields: ProjectFormField[] = [
    "clientId",
    "name",
    "description",
    "status",
    "managerId",
    "startDate",
    "dueDate",
    "clientVisible",
    "progressPercent",
  ];

  for (const issue of issues) {
    const field = issue.path[0];
    if (typeof field === "string" && fields.includes(field as ProjectFormField)) {
      errors[field as ProjectFormField] ??= issue.message;
    }
  }

  return errors;
}

function getTaskErrors(
  issues: z.ZodIssue[]
): NonNullable<TaskActionState["errors"]> {
  const errors: NonNullable<TaskActionState["errors"]> = {};
  const fields: TaskFormField[] = [
    "title",
    "description",
    "status",
    "priority",
    "assigneeId",
    "dueDate",
    "clientVisible",
  ];

  for (const issue of issues) {
    const field = issue.path[0];
    if (typeof field === "string" && fields.includes(field as TaskFormField)) {
      errors[field as TaskFormField] ??= issue.message;
    }
  }

  return errors;
}

function projectFormInput(formData: FormData) {
  return {
    name: formData.get("name"),
    description: formData.get("description"),
    status: formData.get("status"),
    managerId: projectFormValue.nullableUuid(formData.get("managerId")),
    startDate: projectFormValue.nullableDate(formData.get("startDate")),
    dueDate: projectFormValue.nullableDate(formData.get("dueDate")),
    clientVisible: formData.get("clientVisible") === "on",
    progressPercent: formData.get("progressPercent"),
    projectCode: formData.get("projectCode"),
    budgetTotal: formData.get("budgetTotal"),
    revenueExpected: formData.get("revenueExpected"),
    costIncurred: formData.get("costIncurred"),
  };
}

function taskFormInput(formData: FormData) {
  const recurrenceRule = formData.get("recurrenceRule");
  return {
    title: formData.get("title"),
    description: formData.get("description"),
    status: formData.get("status"),
    priority: formData.get("priority"),
    assigneeId: projectFormValue.nullableUuid(formData.get("assigneeId")),
    dueDate: projectFormValue.nullableDate(formData.get("dueDate")),
    clientVisible: formData.get("clientVisible") === "on",
    recurrenceRule:
      recurrenceRule === "daily" ||
      recurrenceRule === "weekly" ||
      recurrenceRule === "monthly"
        ? recurrenceRule
        : null,
    recurrenceEndDate: projectFormValue.nullableDate(
      formData.get("recurrenceEndDate")
    ),
  };
}

async function getProjectStaff(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  clientId: string
) {
  const { data, error } = await supabase.rpc("list_project_staff", {
    target_client_id: clientId,
  });

  if (error) {
    throw error;
  }

  return data;
}

async function validateProjectManager(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  clientId: string,
  managerId: string | null
) {
  if (managerId === null) {
    return true;
  }

  const staff = await getProjectStaff(supabase, clientId);
  return staff.some(
    (person) => person.id === managerId && person.role === "manager"
  );
}

async function validateProjectAssignee(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  projectId: string,
  assigneeId: string | null
) {
  if (assigneeId === null) {
    return true;
  }

  const [{ data: project, error: projectError }, { data: members, error: memberError }] =
    await Promise.all([
      supabase
        .from("projects")
        .select("id, client_id")
        .eq("id", projectId)
        .maybeSingle(),
      supabase
        .from("project_members")
        .select("user_id")
        .eq("project_id", projectId)
        .eq("user_id", assigneeId)
        .is("ended_at", null)
        .maybeSingle(),
    ]);

  if (projectError) throw projectError;
  if (memberError) throw memberError;
  if (!project || !members) return false;

  const staff = await getProjectStaff(supabase, project.client_id);
  return staff.some((person) => person.id === assigneeId);
}

export async function createProject(
  _previousState: ProjectActionState,
  formData: FormData
): Promise<ProjectActionState> {
  if (!isPhase4Enabled()) {
    return { message: "Phase 4 is not enabled in this environment." };
  }

  const actor = await requireRole(["super_admin", "admin", "manager"]);
  const parsed = createProjectSchema.safeParse({
    clientId: formData.get("clientId"),
    ...projectFormInput(formData),
  });

  if (!parsed.success) {
    return { errors: getProjectErrors(parsed.error.issues) };
  }

  const supabase = await createSupabaseServerClient();
  const { data: clientDetails, error: clientError } = await supabase
    .from("client_staff_details")
    .select("client_id, status")
    .eq("client_id", parsed.data.clientId)
    .maybeSingle();

  if (clientError) throw clientError;
  if (!clientDetails || clientDetails.status !== "active") {
    return {
      message: "Choose an active client company. No project was created.",
    };
  }

  if (
    !(await validateProjectManager(
      supabase,
      parsed.data.clientId,
      parsed.data.managerId
    ))
  ) {
    return {
      message:
        "The selected project manager is not actively assigned to this client.",
    };
  }

  const { data: project, error: createError } = await supabase
    .from("projects")
    .insert({
      client_id: parsed.data.clientId,
      name: parsed.data.name,
      description: parsed.data.description,
      status: parsed.data.status,
      manager_id: parsed.data.managerId,
      start_date: parsed.data.startDate,
      due_date: parsed.data.dueDate,
      client_visible: parsed.data.clientVisible,
      progress_percent: parsed.data.progressPercent,
      project_code: parsed.data.projectCode,
      budget_total: parsed.data.budgetTotal,
      revenue_expected: parsed.data.revenueExpected,
      cost_incurred: parsed.data.costIncurred,
    })
    .select(
      "id, client_id, name, description, status, manager_id, start_date, due_date, client_visible, progress_percent"
    )
    .single();

  if (createError) throw createError;

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "project.created",
      entity_type: "project",
      entity_id: project.id,
      new_data: {
        id: project.id,
        client_id: project.client_id,
        name: project.name,
        status: project.status,
        manager_id: project.manager_id,
        start_date: project.start_date,
        due_date: project.due_date,
        progress_percent: project.progress_percent,
      },
    },
    createSupabaseAdminClient()
  );

  revalidatePath("/admin/projects");
  return { message: "Project created.", success: true };
}

export async function updateProject(
  _previousState: ProjectActionState,
  formData: FormData
): Promise<ProjectActionState> {
  if (!isPhase4Enabled()) {
    return { message: "Phase 4 is not enabled in this environment." };
  }

  const actor = await requireRole(["super_admin", "admin", "manager"]);
  const parsed = updateProjectSchema.safeParse({
    projectId: formData.get("projectId"),
    ...projectFormInput(formData),
  });

  if (!parsed.success) {
    return { errors: getProjectErrors(parsed.error.issues) };
  }

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: lookupError } = await supabase
    .from("projects")
    .select(
      "id, client_id, name, description, status, manager_id, start_date, due_date, client_visible, progress_percent"
    )
    .eq("id", parsed.data.projectId)
    .maybeSingle();

  if (lookupError) throw lookupError;
  if (!existing) return { message: "This project is no longer available." };

  const managerStillAssigned =
    parsed.data.managerId === existing.manager_id ||
    (await validateProjectManager(
      supabase,
      existing.client_id,
      parsed.data.managerId
    ));

  if (!managerStillAssigned) {
    return {
      message:
        "The selected project manager is not actively assigned to this client.",
    };
  }

  const { data: project, error: updateError } = await supabase
    .from("projects")
    .update({
      name: parsed.data.name,
      description: parsed.data.description,
      status: parsed.data.status,
      manager_id: parsed.data.managerId,
      start_date: parsed.data.startDate,
      due_date: parsed.data.dueDate,
      client_visible: parsed.data.clientVisible,
      progress_percent: parsed.data.progressPercent,
      project_code: parsed.data.projectCode,
      budget_total: parsed.data.budgetTotal,
      revenue_expected: parsed.data.revenueExpected,
      cost_incurred: parsed.data.costIncurred,
    })
    .eq("id", existing.id)
    .select(
      "id, client_id, name, description, status, manager_id, start_date, due_date, client_visible, progress_percent"
    )
    .maybeSingle();

  if (updateError) throw updateError;
  if (!project) return { message: "This project could not be updated." };

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "project.updated",
      entity_type: "project",
      entity_id: project.id,
      old_data: {
        name: existing.name,
        status: existing.status,
        manager_id: existing.manager_id,
        start_date: existing.start_date,
        due_date: existing.due_date,
        client_visible: existing.client_visible,
        progress_percent: existing.progress_percent,
      },
      new_data: {
        name: project.name,
        status: project.status,
        manager_id: project.manager_id,
        start_date: project.start_date,
        due_date: project.due_date,
        client_visible: project.client_visible,
        progress_percent: project.progress_percent,
      },
    },
    createSupabaseAdminClient()
  );

  revalidatePath("/admin/projects");
  revalidatePath(`/admin/projects/${project.id}`);
  revalidatePath("/portal/projects");
  revalidatePath("/portal");
  return { message: "Project saved.", success: true };
}

export async function createTask(
  _previousState: TaskActionState,
  formData: FormData
): Promise<TaskActionState> {
  if (!isPhase4Enabled()) {
    return { message: "Phase 4 is not enabled in this environment." };
  }

  const actor = await requireRole(["super_admin", "admin", "manager"]);
  const parsed = createTaskSchema.safeParse({
    projectId: formData.get("projectId"),
    ...taskFormInput(formData),
  });

  if (!parsed.success) {
    return { errors: getTaskErrors(parsed.error.issues) };
  }

  const supabase = await createSupabaseServerClient();
  if (
    !(await validateProjectAssignee(
      supabase,
      parsed.data.projectId,
      parsed.data.assigneeId
    ))
  ) {
    return {
      message:
        "Choose an active member of this project as the task assignee.",
    };
  }

  const { data: task, error: createError } = await supabase
    .from("tasks")
    .insert({
      project_id: parsed.data.projectId,
      title: parsed.data.title,
      description: parsed.data.description,
      status: parsed.data.status,
      priority: parsed.data.priority,
      assignee_id: parsed.data.assigneeId,
      due_date: parsed.data.dueDate,
      client_visible: parsed.data.clientVisible,
      recurrence_rule: parsed.data.recurrenceRule,
      recurrence_end_date: parsed.data.recurrenceEndDate,
    })
    .select(
      "id, project_id, title, description, status, priority, assignee_id, due_date, client_visible"
    )
    .single();

  if (createError) throw createError;

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "task.created",
      entity_type: "task",
      entity_id: task.id,
      new_data: {
        id: task.id,
        project_id: task.project_id,
        title: task.title,
        status: task.status,
        priority: task.priority,
        assignee_id: task.assignee_id,
        due_date: task.due_date,
        client_visible: task.client_visible,
      },
    },
    createSupabaseAdminClient()
  );

  revalidatePath(`/admin/projects/${parsed.data.projectId}`);
  revalidatePath("/portal/projects");
  revalidatePath("/portal");
  return { message: "Task created.", success: true };
}

export async function updateTask(
  _previousState: TaskActionState,
  formData: FormData
): Promise<TaskActionState> {
  if (!isPhase4Enabled()) {
    return { message: "Phase 4 is not enabled in this environment." };
  }

  const actor = await requireRole(["super_admin", "admin", "manager"]);
  const parsed = updateTaskSchema.safeParse({
    taskId: formData.get("taskId"),
    ...taskFormInput(formData),
  });

  if (!parsed.success) {
    return { errors: getTaskErrors(parsed.error.issues) };
  }

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: lookupError } = await supabase
    .from("tasks")
    .select(
      "id, project_id, title, description, status, priority, assignee_id, due_date, client_visible"
    )
    .eq("id", parsed.data.taskId)
    .maybeSingle();

  if (lookupError) throw lookupError;
  if (!existing) return { message: "This task is no longer available." };

  if (
    !(await validateProjectAssignee(
      supabase,
      existing.project_id,
      parsed.data.assigneeId
    ))
  ) {
    return {
      message:
        "Choose an active member of this project as the task assignee.",
    };
  }

  const { data: task, error: updateError } = await supabase
    .from("tasks")
    .update({
      title: parsed.data.title,
      description: parsed.data.description,
      status: parsed.data.status,
      priority: parsed.data.priority,
      assignee_id: parsed.data.assigneeId,
      due_date: parsed.data.dueDate,
      client_visible: parsed.data.clientVisible,
      recurrence_rule: parsed.data.recurrenceRule,
      recurrence_end_date: parsed.data.recurrenceEndDate,
    })
    .eq("id", existing.id)
    .select(
      "id, project_id, title, description, status, priority, assignee_id, due_date, client_visible"
    )
    .maybeSingle();

  if (updateError) throw updateError;
  if (!task) return { message: "This task could not be updated." };

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "task.updated",
      entity_type: "task",
      entity_id: task.id,
      old_data: {
        title: existing.title,
        status: existing.status,
        priority: existing.priority,
        assignee_id: existing.assignee_id,
        due_date: existing.due_date,
        client_visible: existing.client_visible,
      },
      new_data: {
        title: task.title,
        status: task.status,
        priority: task.priority,
        assignee_id: task.assignee_id,
        due_date: task.due_date,
        client_visible: task.client_visible,
      },
    },
    createSupabaseAdminClient()
  );

  revalidatePath(`/admin/projects/${existing.project_id}`);
  revalidatePath("/portal/projects");
  revalidatePath("/portal");
  return { message: "Task saved.", success: true };
}

export async function addProjectMember(
  _previousState: ProjectMemberActionState,
  formData: FormData
): Promise<ProjectMemberActionState> {
  if (!isPhase4Enabled()) {
    return { message: "Phase 4 is not enabled in this environment." };
  }

  const actor = await requireRole(["super_admin", "admin", "manager"]);
  const parsed = z
    .object({ projectId: z.uuid(), userId: z.uuid() })
    .safeParse({
      projectId: formData.get("projectId"),
      userId: formData.get("userId"),
    });

  if (!parsed.success) {
    return { message: "This project member selection is invalid." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: project, error: projectError } = await supabase
    .from("projects")
    .select("id, client_id")
    .eq("id", parsed.data.projectId)
    .maybeSingle();

  if (projectError) throw projectError;
  if (!project) return { message: "This project is no longer available." };

  const staff = await getProjectStaff(supabase, project.client_id);
  if (!staff.some((person) => person.id === parsed.data.userId)) {
    return {
      message:
        "Choose an active staff member assigned to this client.",
    };
  }

  const { data: existing, error: existingError } = await supabase
    .from("project_members")
    .select("id, ended_at")
    .eq("project_id", project.id)
    .eq("user_id", parsed.data.userId)
    .maybeSingle();

  if (existingError) throw existingError;
  if (existing && existing.ended_at === null) {
    return {
      message: "This staff member is already active on the project.",
      success: true,
    };
  }

  const memberResult = existing
    ? await supabase
        .from("project_members")
        .update({ ended_at: null })
        .eq("id", existing.id)
        .select("id, project_id, user_id, ended_at")
        .maybeSingle()
    : await supabase
        .from("project_members")
        .insert({ project_id: project.id, user_id: parsed.data.userId })
        .select("id, project_id, user_id, ended_at")
        .single();

  if (memberResult.error) throw memberResult.error;
  if (!memberResult.data) {
    return { message: "The project membership could not be saved." };
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: existing ? "project.member_restored" : "project.member_added",
      entity_type: "project_member",
      entity_id: memberResult.data.id,
      new_data: memberResult.data,
    },
    createSupabaseAdminClient()
  );

  revalidatePath(`/admin/projects/${project.id}`);
  return { message: "Project membership saved.", success: true };
}

export async function endProjectMember(
  _previousState: ProjectMemberActionState,
  formData: FormData
): Promise<ProjectMemberActionState> {
  if (!isPhase4Enabled()) {
    return { message: "Phase 4 is not enabled in this environment." };
  }

  const actor = await requireRole(["super_admin", "admin", "manager"]);
  const memberId = z.uuid().safeParse(formData.get("memberId"));
  if (!memberId.success) {
    return { message: "This project membership is invalid." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: lookupError } = await supabase
    .from("project_members")
    .select("id, project_id, user_id, ended_at")
    .eq("id", memberId.data)
    .maybeSingle();

  if (lookupError) throw lookupError;
  if (!existing) return { message: "This project membership is unavailable." };
  if (existing.ended_at !== null) {
    return { message: "This project membership has already ended.", success: true };
  }

  const { data: member, error: updateError } = await supabase
    .from("project_members")
    .update({ ended_at: new Date().toISOString() })
    .eq("id", existing.id)
    .select("id, project_id, user_id, ended_at")
    .maybeSingle();

  if (updateError) throw updateError;
  if (!member) {
    return { message: "This project membership could not be ended." };
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "project.member_ended",
      entity_type: "project_member",
      entity_id: member.id,
      old_data: existing,
      new_data: member,
    },
    createSupabaseAdminClient()
  );

  revalidatePath(`/admin/projects/${member.project_id}`);
  return { message: "Project membership ended.", success: true };
}

export async function createProjectMilestone(
  _previousState: ProjectExtensionActionState,
  formData: FormData
): Promise<ProjectExtensionActionState> {
  if (!isPhase4Enabled()) {
    return { message: "Phase 4 is not enabled in this environment." };
  }

  const actor = await requireRole(["super_admin", "admin", "manager"]);
  const parsed = z.object({
    projectId: z.uuid(),
    name: z.string().trim().min(1).max(200),
    description: z.string().trim().max(8000),
    dueDate: z.string().trim().optional().nullable(),
  }).safeParse({
    projectId: formData.get("projectId"),
    name: formData.get("name"),
    description: formData.get("description") ?? "",
    dueDate: formData.get("dueDate") || null,
  });

  if (!parsed.success) {
    return { message: "Enter a valid milestone name and dates." };
  }
  if (parsed.data.dueDate && !z.iso.date().safeParse(parsed.data.dueDate).success) {
    return { message: "Choose a valid milestone due date." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: canManage, error: permissionError } = await supabase.rpc(
    "can_manage_project",
    { target_project_id: parsed.data.projectId }
  );
  if (permissionError) throw permissionError;
  if (!canManage) return { message: "You cannot manage this project." };

  const { data: milestone, error } = await supabase
    .from("project_milestones")
    .insert({
      project_id: parsed.data.projectId,
      name: parsed.data.name,
      description: parsed.data.description,
      due_date: parsed.data.dueDate,
      status: "pending",
      created_by: actor.id,
    })
    .select("id")
    .single();
  if (error) throw error;

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "project.milestone_created",
      entity_type: "project_milestone",
      entity_id: milestone.id,
      new_data: {
        project_id: parsed.data.projectId,
        name: parsed.data.name,
        due_date: parsed.data.dueDate,
        status: "pending",
      },
    },
    createSupabaseAdminClient()
  );
  revalidatePath(`/admin/projects/${parsed.data.projectId}`);
  revalidatePath("/portal/projects");
  return { message: "Milestone created.", success: true };
}

export async function createTaskChecklistItem(
  _previousState: ProjectExtensionActionState,
  formData: FormData
): Promise<ProjectExtensionActionState> {
  if (!isPhase4Enabled()) {
    return { message: "Phase 4 is not enabled in this environment." };
  }

  const actor = await requireRole([
    "super_admin",
    "admin",
    "manager",
    "employee",
  ]);
  const parsed = z.object({
    taskId: z.uuid(),
    projectId: z.uuid(),
    title: z.string().trim().min(1).max(200),
  }).safeParse({
    taskId: formData.get("taskId"),
    projectId: formData.get("projectId"),
    title: formData.get("title"),
  });
  if (!parsed.success) return { message: "Enter a checklist item." };

  const supabase = await createSupabaseServerClient();
  const { data: canManage, error: permissionError } = await supabase.rpc(
    "can_manage_project",
    { target_project_id: parsed.data.projectId }
  );
  if (permissionError) throw permissionError;

  const { data: task, error: taskError } = await supabase
    .from("tasks")
    .select("id, assignee_id")
    .eq("id", parsed.data.taskId)
    .maybeSingle();
  if (taskError) throw taskError;
  if (!task || (!canManage && task.assignee_id !== actor.id)) {
    return { message: "You cannot edit this task checklist." };
  }

  const { error } = await supabase
    .from("task_checklist_items")
    .insert({ task_id: task.id, title: parsed.data.title });
  if (error) throw error;

  revalidatePath(`/admin/projects/${parsed.data.projectId}`);
  return { message: "Checklist item added.", success: true };
}

export async function toggleTaskChecklistItem(
  _previousState: ProjectExtensionActionState,
  formData: FormData
): Promise<ProjectExtensionActionState> {
  if (!isPhase4Enabled()) {
    return { message: "Phase 4 is not enabled in this environment." };
  }

  const actor = await requireRole([
    "super_admin",
    "admin",
    "manager",
    "employee",
  ]);
  const parsed = z.object({
    itemId: z.uuid(),
    projectId: z.uuid(),
    completed: z.enum(["on", "off"]),
  }).safeParse({
    itemId: formData.get("itemId"),
    projectId: formData.get("projectId"),
    completed: formData.get("completed") === "on" ? "on" : "off",
  });
  if (!parsed.success) return { message: "This checklist item is invalid." };

  const supabase = await createSupabaseServerClient();
  const completed = parsed.data.completed === "on";
  const { data: item, error } = await supabase
    .from("task_checklist_items")
    .update({
      completed,
      completed_by: completed ? actor.id : null,
      completed_at: completed ? new Date().toISOString() : null,
    })
    .eq("id", parsed.data.itemId)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!item) return { message: "This checklist item is unavailable." };

  revalidatePath(`/admin/projects/${parsed.data.projectId}`);
  return { message: "Checklist updated.", success: true };
}

export async function createTaskDependency(
  _previousState: ProjectExtensionActionState,
  formData: FormData
): Promise<ProjectExtensionActionState> {
  if (!isPhase4Enabled()) {
    return { message: "Phase 4 is not enabled in this environment." };
  }

  const actor = await requireRole(["super_admin", "admin", "manager"]);
  const parsed = z.object({
    projectId: z.uuid(),
    taskId: z.uuid(),
    dependsOnTaskId: z.uuid(),
  }).safeParse({
    projectId: formData.get("projectId"),
    taskId: formData.get("taskId"),
    dependsOnTaskId: formData.get("dependsOnTaskId"),
  });
  if (!parsed.success) return { message: "Choose a valid task dependency." };
  if (parsed.data.taskId === parsed.data.dependsOnTaskId) {
    return { message: "A task cannot depend on itself." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: canManage, error: permissionError } = await supabase.rpc(
    "can_manage_project",
    { target_project_id: parsed.data.projectId }
  );
  if (permissionError) throw permissionError;
  if (!canManage) return { message: "You cannot manage this project." };

  const { data: tasks, error: taskError } = await supabase
    .from("tasks")
    .select("id")
    .eq("project_id", parsed.data.projectId)
    .in("id", [parsed.data.taskId, parsed.data.dependsOnTaskId]);
  if (taskError) throw taskError;
  if (tasks.length !== 2) {
    return { message: "Both tasks must belong to this project." };
  }

  const { error } = await supabase
    .from("task_dependencies")
    .insert({
      task_id: parsed.data.taskId,
      depends_on_task_id: parsed.data.dependsOnTaskId,
      created_by: actor.id,
    });
  if (error) throw error;

  revalidatePath(`/admin/projects/${parsed.data.projectId}`);
  return { message: "Task dependency added.", success: true };
}

export async function createTaskComment(
  _previousState: ProjectExtensionActionState,
  formData: FormData
): Promise<ProjectExtensionActionState> {
  if (!isPhase4Enabled()) {
    return { message: "Phase 4 is not enabled in this environment." };
  }

  const actor = await requireRole([
    "super_admin",
    "admin",
    "manager",
    "employee",
  ]);
  const parsed = z.object({
    projectId: z.uuid(),
    taskId: z.uuid(),
    body: z.string().trim().min(1).max(8000),
    clientVisible: z.enum(["on", "off"]),
  }).safeParse({
    projectId: formData.get("projectId"),
    taskId: formData.get("taskId"),
    body: formData.get("body"),
    clientVisible: formData.get("clientVisible") === "on" ? "on" : "off",
  });
  if (!parsed.success) return { message: "Enter a comment." };

  const supabase = await createSupabaseServerClient();
  const { data: task, error: taskError } = await supabase
    .from("tasks")
    .select("id")
    .eq("id", parsed.data.taskId)
    .eq("project_id", parsed.data.projectId)
    .maybeSingle();
  if (taskError) throw taskError;
  if (!task) return { message: "This task is unavailable." };

  const { error } = await supabase
    .from("task_comments")
    .insert({
      task_id: task.id,
      author_id: actor.id,
      body: parsed.data.body,
      client_visible: parsed.data.clientVisible === "on",
    });
  if (error) throw error;

  revalidatePath(`/admin/projects/${parsed.data.projectId}`);
  revalidatePath("/portal/projects");
  return { message: "Comment added.", success: true };
}
