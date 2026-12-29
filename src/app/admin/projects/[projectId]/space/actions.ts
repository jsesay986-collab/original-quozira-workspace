"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { isClientProjectSpaceEnabled } from "@/lib/project-space/availability";
import { createProjectSpaceCode } from "@/lib/project-space/security";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ProjectSpaceActionState = {
  message?: string;
  success?: boolean;
  code?: string;
  expiresAt?: string;
};

const settingsSchema = z.object({
  projectId: z.uuid(),
  enabled: z.boolean(),
  scopeIncluded: z.string().max(12000),
  scopeExcluded: z.string().max(12000),
  previewPath: z
    .string()
    .trim()
    .max(500)
    .transform((value) => value || null)
    .refine(
      (value) =>
        value === null ||
        (/^\/[A-Za-z0-9._~/-]+$/.test(value) &&
          !/(^|\/)\.\.?($|\/)/.test(value)),
      "Use a safe path beginning with /, not a full URL."
    ),
});

async function requireProject(projectId: string) {
  const supabase = await createSupabaseServerClient();
  const [projectResult, accessResult] = await Promise.all([
    supabase
      .from("projects")
      .select("id")
      .eq("id", projectId)
      .maybeSingle(),
    supabase.rpc("can_manage_project", { target_project_id: projectId }),
  ]);
  if (projectResult.error) throw projectResult.error;
  if (accessResult.error) throw accessResult.error;
  return Boolean(projectResult.data && accessResult.data);
}

function refreshProjectSpace(projectId: string) {
  revalidatePath(`/admin/projects/${projectId}`);
  revalidatePath(`/admin/projects/${projectId}/space`);
  revalidatePath("/admin/projects");
}

export async function saveProjectSpace(
  _previousState: ProjectSpaceActionState,
  formData: FormData
): Promise<ProjectSpaceActionState> {
  if (!isClientProjectSpaceEnabled()) {
    return { message: "Client Project Space is not enabled." };
  }
  const actor = await requireRole(["super_admin", "admin", "manager"]);
  const parsed = settingsSchema.safeParse({
    projectId: formData.get("projectId"),
    enabled: formData.get("enabled") === "on",
    scopeIncluded: formData.get("scopeIncluded"),
    scopeExcluded: formData.get("scopeExcluded"),
    previewPath: formData.get("previewPath") ?? "",
  });
  if (!parsed.success) {
    return { message: parsed.error.issues[0]?.message ?? "Check the form values." };
  }
  if (!(await requireProject(parsed.data.projectId))) {
    return { message: "This project is not available to your account." };
  }

  const { error } = await createSupabaseAdminClient().rpc(
    "project_space_admin_save_details",
    {
      target_staff_id: actor.id,
      target_project_id: parsed.data.projectId,
      target_enabled: parsed.data.enabled,
      target_scope_included: parsed.data.scopeIncluded,
      target_scope_excluded: parsed.data.scopeExcluded,
      target_preview_path: parsed.data.previewPath,
    }
  );
  if (error) throw error;
  refreshProjectSpace(parsed.data.projectId);
  return { message: "Project space settings saved.", success: true };
}

export async function issueProjectSpaceCode(
  _previousState: ProjectSpaceActionState,
  formData: FormData
): Promise<ProjectSpaceActionState> {
  if (!isClientProjectSpaceEnabled()) {
    return { message: "Client Project Space is not enabled." };
  }
  const actor = await requireRole(["super_admin", "admin", "manager"]);
  const parsed = z.object({
    projectId: z.uuid(),
    expiresDays: z.coerce.number().int().min(1).max(90),
  }).safeParse({
    projectId: formData.get("projectId"),
    expiresDays: formData.get("expiresDays"),
  });
  if (!parsed.success) {
    return { message: "Choose an expiry between 1 and 90 days." };
  }
  if (!(await requireProject(parsed.data.projectId))) {
    return { message: "This project is not available to your account." };
  }

  const { code, codeHash } = createProjectSpaceCode();
  const expiresAt = new Date(
    Date.now() + parsed.data.expiresDays * 24 * 60 * 60 * 1000
  ).toISOString();
  const { error } = await createSupabaseAdminClient().rpc(
    "project_space_admin_issue_code",
    {
      target_staff_id: actor.id,
      target_project_id: parsed.data.projectId,
      target_code_hash: codeHash,
      target_expires_at: expiresAt,
    }
  );
  if (error) throw error;

  refreshProjectSpace(parsed.data.projectId);
  return {
    message: "A new code was issued. It is shown only once.",
    success: true,
    code,
    expiresAt,
  };
}

export async function revokeProjectSpaceCode(
  _previousState: ProjectSpaceActionState,
  formData: FormData
): Promise<ProjectSpaceActionState> {
  if (!isClientProjectSpaceEnabled()) {
    return { message: "Client Project Space is not enabled." };
  }
  const actor = await requireRole(["super_admin", "admin", "manager"]);
  const parsed = z.object({
    projectId: z.uuid(),
    codeId: z.uuid(),
  }).safeParse({
    projectId: formData.get("projectId"),
    codeId: formData.get("codeId"),
  });
  if (!parsed.success || !(await requireProject(parsed.data.projectId))) {
    return { message: "This access code is not available to your account." };
  }

  const { data: revoked, error } = await createSupabaseAdminClient().rpc(
    "project_space_admin_revoke_code",
    {
      target_staff_id: actor.id,
      target_project_id: parsed.data.projectId,
      target_code_id: parsed.data.codeId,
    }
  );
  if (error) throw error;
  if (!revoked) return { message: "That code is already revoked or expired." };
  refreshProjectSpace(parsed.data.projectId);
  return { message: "Access code revoked.", success: true };
}

export async function updateProjectSpaceStage(
  _previousState: ProjectSpaceActionState,
  formData: FormData
): Promise<ProjectSpaceActionState> {
  if (!isClientProjectSpaceEnabled()) {
    return { message: "Client Project Space is not enabled." };
  }
  const actor = await requireRole(["super_admin", "admin", "manager"]);
  const parsed = z.object({
    projectId: z.uuid(),
    stageId: z.uuid(),
    status: z.enum(["not_started", "in_progress", "awaiting_approval"]),
    summary: z.string().max(4000),
  }).safeParse({
    projectId: formData.get("projectId"),
    stageId: formData.get("stageId"),
    status: formData.get("status"),
    summary: formData.get("summary"),
  });
  if (!parsed.success || !(await requireProject(parsed.data.projectId))) {
    return { message: "This project stage is not available to your account." };
  }

  const { data: updated, error } = await createSupabaseAdminClient().rpc(
    "project_space_admin_update_stage",
    {
      target_staff_id: actor.id,
      target_stage_id: parsed.data.stageId,
      target_status: parsed.data.status,
      target_summary: parsed.data.summary,
    }
  );
  if (error) throw error;
  if (!updated) return { message: "This project stage no longer exists." };
  refreshProjectSpace(parsed.data.projectId);
  return { message: "Stage updated.", success: true };
}

export async function updateProjectSpaceThread(
  _previousState: ProjectSpaceActionState,
  formData: FormData
): Promise<ProjectSpaceActionState> {
  if (!isClientProjectSpaceEnabled()) {
    return { message: "Client Project Space is not enabled." };
  }
  const actor = await requireRole(["super_admin", "admin", "manager"]);
  const parsed = z.object({
    projectId: z.uuid(),
    threadId: z.uuid(),
    status: z.enum([
      "open",
      "reviewing",
      "accepted",
      "declined",
      "completed",
      "closed",
    ]).nullable(),
    body: z.string().max(8000),
    internal: z.boolean(),
  }).safeParse({
    projectId: formData.get("projectId"),
    threadId: formData.get("threadId"),
    status: formData.get("status") || null,
    body: formData.get("body") ?? "",
    internal: formData.get("internal") === "on",
  });
  if (
    !parsed.success ||
    !(await requireProject(parsed.data.projectId)) ||
    (!parsed.data.status && !parsed.data.body.trim())
  ) {
    return { message: "Enter a reply or select a status." };
  }

  const { data: updated, error } = await createSupabaseAdminClient().rpc(
    "project_space_admin_update_thread",
    {
      target_staff_id: actor.id,
      target_project_id: parsed.data.projectId,
      target_thread_id: parsed.data.threadId,
      target_status: parsed.data.status,
      target_body: parsed.data.body,
      target_internal: parsed.data.internal,
    }
  );
  if (error) throw error;
  if (!updated) return { message: "This project request is no longer available." };
  refreshProjectSpace(parsed.data.projectId);
  return { message: "Project conversation updated.", success: true };
}

