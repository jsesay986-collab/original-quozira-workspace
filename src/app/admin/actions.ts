"use server";

import { redirect } from "next/navigation";
import { recordAuditEvent } from "@/lib/auth/audit";
import { requireStaffProfile } from "@/lib/auth/guards";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import { isStaffWorkTrackingEnabled } from "@/lib/staff-work-tracking/availability";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function signOutWorkspaceUser() {
  const profile = await requireStaffProfile();
  const supabase = await createSupabaseServerClient();

  if (isPhase4Enabled() && isStaffWorkTrackingEnabled()) {
    const { data: timer, error: timerError } = await supabase
      .from("staff_work_timers")
      .select("id, subscription_id, client_id, project_id, task_id, started_at")
      .eq("employee_id", profile.id)
      .maybeSingle();
    if (timerError) throw timerError;

    if (timer) {
      const { data: hours, error: timerStopError } = await supabase.rpc(
        "stop_staff_work_timer",
        { target_timer_id: timer.id }
      );
      if (timerStopError) throw timerStopError;
      await recordAuditEvent(
        supabase,
        {
          actor_id: profile.id,
          action: "staff.billable_timer_stopped_on_sign_out",
          entity_type: "staff_work_timer",
          entity_id: timer.id,
          old_data: timer,
          new_data: { hours_recorded: hours },
        },
        createSupabaseAdminClient()
      );
    }

    const { data: attendance, error: attendanceError } = await supabase
      .from("staff_attendance_sessions")
      .select("id")
      .eq("employee_id", profile.id)
      .is("clocked_out_at", null)
      .maybeSingle();
    if (attendanceError) throw attendanceError;

    if (attendance) {
      const { data: endedAt, error: endError } = await supabase.rpc(
        "end_staff_attendance",
        { target_session_id: attendance.id }
      );
      if (endError) throw endError;
      await recordAuditEvent(
        supabase,
        {
          actor_id: profile.id,
          action: "staff.attendance_ended_on_sign_out",
          entity_type: "staff_attendance_session",
          entity_id: attendance.id,
          new_data: { clocked_out_at: endedAt },
        },
        createSupabaseAdminClient()
      );
    }
  }

  const { error } = await supabase.auth.signOut();

  if (error) {
    throw error;
  }

  redirect("/login");
}
