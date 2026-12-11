"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/auth/audit";
import { requireRole } from "@/lib/auth/guards";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import {
  allowedWorkRequestStatuses,
  workRequestReviewSchema,
} from "@/lib/admin/work-requests";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type WorkRequestReviewActionState = {
  message?: string;
  success?: boolean;
};

export async function updateWorkRequestStatus(
  _previousState: WorkRequestReviewActionState,
  formData: FormData
): Promise<WorkRequestReviewActionState> {
  if (!isPhase4Enabled()) {
    return { message: "Phase 4 is not enabled in this environment." };
  }

  const actor = await requireRole(["super_admin", "admin", "manager"]);
  const parsed = workRequestReviewSchema.safeParse({
    requestId: formData.get("requestId"),
    status: formData.get("status"),
  });

  if (!parsed.success) {
    return { message: "The work request status selection is invalid." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: lookupError } = await supabase
    .from("work_requests")
    .select("id, status, client_id")
    .eq("id", parsed.data.requestId)
    .maybeSingle();

  if (lookupError) throw lookupError;
  if (!existing) return { message: "This work request is unavailable." };
  if (!allowedWorkRequestStatuses(existing.status).includes(parsed.data.status)) {
    return {
      message: `A request cannot move from ${existing.status} to ${parsed.data.status}.`,
    };
  }
  if (existing.status === parsed.data.status) {
    return { message: "The work request status is unchanged.", success: true };
  }

  const { data: updated, error: updateError } = await supabase
    .from("work_requests")
    .update({ status: parsed.data.status })
    .eq("id", existing.id)
    .eq("status", existing.status)
    .is("converted_project_id", null)
    .select("id, status, client_id")
    .maybeSingle();

  if (updateError) throw updateError;
  if (!updated) {
    return {
      message:
        "The request changed while you were reviewing it. Reload and verify its current status.",
    };
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "work_request.status_updated",
      entity_type: "work_request",
      entity_id: updated.id,
      old_data: { status: existing.status },
      new_data: { status: updated.status },
    },
    createSupabaseAdminClient()
  );

  revalidatePath("/admin/work-requests");
  revalidatePath("/portal/work-requests");
  revalidatePath("/portal");
  return { message: "Work request status updated.", success: true };
}

export async function convertWorkRequestToProject(
  _previousState: WorkRequestReviewActionState,
  formData: FormData
): Promise<WorkRequestReviewActionState> {
  if (!isPhase4Enabled()) {
    return { message: "Phase 4 is not enabled in this environment." };
  }

  const actor = await requireRole(["super_admin", "admin", "manager"]);
  const requestId = z.uuid().safeParse(formData.get("requestId"));

  if (!requestId.success) {
    return { message: "This work request is invalid." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: lookupError } = await supabase
    .from("work_requests")
    .select("id, client_id, status, converted_project_id")
    .eq("id", requestId.data)
    .maybeSingle();

  if (lookupError) throw lookupError;
  if (!existing) return { message: "This work request is unavailable." };
  if (existing.status === "converted" && existing.converted_project_id) {
    return { message: "This request has already been converted.", success: true };
  }
  if (existing.status !== "accepted") {
    return { message: "Accept this request before converting it." };
  }

  const { data: projectId, error: convertError } = await supabase.rpc(
    "convert_work_request_to_project",
    { target_request_id: existing.id }
  );

  if (convertError) throw convertError;
  if (!projectId) {
    throw new Error("The work request conversion returned no project identifier.");
  }

  const { data: updated, error: updatedError } = await supabase
    .from("work_requests")
    .select("id, status, converted_project_id")
    .eq("id", existing.id)
    .maybeSingle();

  if (updatedError) throw updatedError;
  if (
    !updated ||
    updated.status !== "converted" ||
    updated.converted_project_id !== projectId
  ) {
    throw new Error("The converted work request could not be verified.");
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "work_request.converted",
      entity_type: "work_request",
      entity_id: existing.id,
      old_data: { status: existing.status },
      new_data: {
        status: updated.status,
        converted_project_id: updated.converted_project_id,
      },
    },
    createSupabaseAdminClient()
  );

  revalidatePath("/admin/work-requests");
  revalidatePath(`/admin/projects/${projectId}`);
  revalidatePath("/admin/projects");
  revalidatePath("/portal/work-requests");
  revalidatePath("/portal/projects");
  revalidatePath("/portal");
  return { message: "Work request converted to a project.", success: true };
}
