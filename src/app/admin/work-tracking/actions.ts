"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/auth/audit";
import { requireRole, requireStaffProfile } from "@/lib/auth/guards";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import { isStaffWorkTrackingEnabled } from "@/lib/staff-work-tracking/availability";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type WorkTrackingActionState = {
  message?: string;
  success?: boolean;
};

function isEnabled() {
  return isPhase4Enabled() && isStaffWorkTrackingEnabled();
}

export async function startAttendance(
  previousState: WorkTrackingActionState,
  formData: FormData
): Promise<WorkTrackingActionState> {
  void previousState;
  void formData;
  if (!isEnabled()) {
    return { message: "Attendance tracking is not enabled in this environment." };
  }

  const profile = await requireStaffProfile();
  const supabase = await createSupabaseServerClient();
  const { data: sessionId, error } = await supabase.rpc(
    "start_staff_attendance"
  );
  if (error) {
    return {
      message:
        error.code === "23505"
          ? "You are already online."
          : error.message,
    };
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: profile.id,
      action: "staff.attendance_started",
      entity_type: "staff_attendance_session",
      entity_id: sessionId,
    },
    createSupabaseAdminClient()
  );
  revalidatePath("/admin");
  return { message: "You are online.", success: true };
}

export async function endAttendance(
  _previousState: WorkTrackingActionState,
  formData: FormData
): Promise<WorkTrackingActionState> {
  if (!isEnabled()) {
    return { message: "Attendance tracking is not enabled in this environment." };
  }

  const profile = await requireStaffProfile();
  const sessionId = z.uuid().safeParse(formData.get("sessionId"));
  if (!sessionId.success) {
    return { message: "The active attendance session could not be identified." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: endedAt, error } = await supabase.rpc(
    "end_staff_attendance",
    { target_session_id: sessionId.data }
  );
  if (error) return { message: error.message };

  await recordAuditEvent(
    supabase,
    {
      actor_id: profile.id,
      action: "staff.attendance_ended",
      entity_type: "staff_attendance_session",
      entity_id: sessionId.data,
      new_data: { clocked_out_at: endedAt },
    },
    createSupabaseAdminClient()
  );
  revalidatePath("/admin");
  return { message: "You are offline.", success: true };
}

export async function startWorkTimer(
  _previousState: WorkTrackingActionState,
  formData: FormData
): Promise<WorkTrackingActionState> {
  if (!isEnabled()) {
    return { message: "Billable timers are not enabled in this environment." };
  }

  const profile = await requireRole(["manager", "employee"]);
  const projectValue = formData.get("projectId");
  const taskValue = formData.get("taskId");
  const parsed = z
    .object({
      subscriptionId: z.uuid(),
      projectId: z.uuid().nullable(),
      taskId: z.uuid().nullable(),
      description: z.string().trim().max(2000),
    })
    .refine((value) => value.taskId === null || value.projectId !== null, {
      error: "Choose a project when selecting a task.",
      path: ["taskId"],
    })
    .safeParse({
      subscriptionId: formData.get("subscriptionId"),
      projectId:
        typeof projectValue === "string" && projectValue.trim() !== ""
          ? projectValue
          : null,
      taskId:
        typeof taskValue === "string" && taskValue.trim() !== ""
          ? taskValue
          : null,
      description: formData.get("description"),
    });

  if (!parsed.success) {
    return {
      message: parsed.error.issues[0]?.message ?? "Check the timer details.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: timerId, error } = await supabase.rpc(
    "start_staff_work_timer",
    {
      target_subscription_id: parsed.data.subscriptionId,
      target_project_id: parsed.data.projectId,
      target_task_id: parsed.data.taskId,
      target_description: parsed.data.description,
    }
  );
  if (error) return { message: error.message };

  await recordAuditEvent(
    supabase,
    {
      actor_id: profile.id,
      action: "staff.billable_timer_started",
      entity_type: "staff_work_timer",
      entity_id: timerId,
      new_data: {
        subscription_id: parsed.data.subscriptionId,
        project_id: parsed.data.projectId,
        task_id: parsed.data.taskId,
        description: parsed.data.description,
      },
    },
    createSupabaseAdminClient()
  );
  revalidatePath("/admin");
  return { message: "Billable work timer started.", success: true };
}

export async function stopWorkTimer(
  _previousState: WorkTrackingActionState,
  formData: FormData
): Promise<WorkTrackingActionState> {
  if (!isEnabled()) {
    return { message: "Billable timers are not enabled in this environment." };
  }

  const profile = await requireRole(["manager", "employee"]);
  const timerId = z.uuid().safeParse(formData.get("timerId"));
  if (!timerId.success) {
    return { message: "The active work timer could not be identified." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: timer, error: timerError } = await supabase
    .from("staff_work_timers")
    .select("id, subscription_id, client_id, project_id, task_id, started_at")
    .eq("id", timerId.data)
    .eq("employee_id", profile.id)
    .maybeSingle();
  if (timerError) throw timerError;
  if (!timer) {
    return { message: "The active work timer was not found. Reload and retry." };
  }

  const { data: hours, error } = await supabase.rpc(
    "stop_staff_work_timer",
    { target_timer_id: timerId.data }
  );
  if (error) return { message: error.message };

  await recordAuditEvent(
    supabase,
    {
      actor_id: profile.id,
      action: "staff.billable_timer_stopped",
      entity_type: "staff_work_timer",
      entity_id: timerId.data,
      old_data: timer,
      new_data: { hours_recorded: hours },
    },
    createSupabaseAdminClient()
  );
  revalidatePath("/admin");
  revalidatePath("/admin/time-entries");
  revalidatePath("/portal/services");
  return {
    message: `${Number(hours).toFixed(4)} billable hours recorded.`,
    success: true,
  };
}
