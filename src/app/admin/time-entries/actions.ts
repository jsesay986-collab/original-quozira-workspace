"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/auth/audit";
import { requireRole } from "@/lib/auth/guards";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import {
  timeEntrySchema,
  type TimeEntryField,
} from "@/lib/admin/time-entries";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type TimeEntryActionState = {
  errors?: Partial<Record<TimeEntryField, string>>;
  message?: string;
  success?: boolean;
};

function getValidationErrors(
  issues: z.ZodIssue[]
): NonNullable<TimeEntryActionState["errors"]> {
  const errors: NonNullable<TimeEntryActionState["errors"]> = {};

  for (const issue of issues) {
    const field = issue.path[0];
    if (
      field === "subscriptionId" ||
      field === "projectId" ||
      field === "workDate" ||
      field === "hours" ||
      field === "description" ||
      field === "billable"
    ) {
      errors[field] ??= issue.message;
    }
  }

  return errors;
}

export async function createTimeEntry(
  _previousState: TimeEntryActionState,
  formData: FormData
): Promise<TimeEntryActionState> {
  if (!isPhase4Enabled()) {
    return { message: "Phase 4 is not enabled in this environment." };
  }

  const actor = await requireRole(["manager", "employee"]);
  const projectId = formData.get("projectId");
  const parsed = timeEntrySchema.safeParse({
    subscriptionId: formData.get("subscriptionId"),
    projectId:
      typeof projectId === "string" && projectId.trim() !== ""
        ? projectId
        : null,
    workDate: formData.get("workDate"),
    hours: formData.get("hours"),
    description: formData.get("description"),
    billable: formData.get("billable") === "on",
  });

  if (!parsed.success) {
    return { errors: getValidationErrors(parsed.error.issues) };
  }

  const supabase = await createSupabaseServerClient();
  const { data: subscription, error: subscriptionError } = await supabase
    .from("client_subscriptions")
    .select("id, client_id, start_date, end_date, status")
    .eq("id", parsed.data.subscriptionId)
    .maybeSingle();

  if (subscriptionError) {
    throw subscriptionError;
  }
  if (
    !subscription ||
    subscription.status !== "active" ||
    parsed.data.workDate < subscription.start_date ||
    (subscription.end_date !== null &&
      parsed.data.workDate > subscription.end_date)
  ) {
    return {
      message:
        "Choose an active subscription that covers the work date. No time entry was saved.",
    };
  }

  if (parsed.data.projectId) {
    const { data: project, error: projectError } = await supabase
      .from("projects")
      .select("id, client_id")
      .eq("id", parsed.data.projectId)
      .maybeSingle();

    if (projectError) {
      throw projectError;
    }
    if (!project || project.client_id !== subscription.client_id) {
      return {
        message:
          "The selected project does not belong to this subscription's client. No time entry was saved.",
      };
    }
  }

  const { data: entry, error: insertError } = await supabase
    .from("time_entries")
    .insert({
      employee_id: actor.id,
      client_id: subscription.client_id,
      subscription_id: subscription.id,
      project_id: parsed.data.projectId,
      work_date: parsed.data.workDate,
      hours: parsed.data.hours,
      description: parsed.data.description,
      billable: parsed.data.billable,
    })
    .select(
      "id, employee_id, client_id, subscription_id, project_id, work_date, hours, billable"
    )
    .single();

  if (insertError) {
    throw insertError;
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "time_entry.created",
      entity_type: "time_entry",
      entity_id: entry.id,
      new_data: entry,
    },
    createSupabaseAdminClient()
  );

  revalidatePath("/admin/time-entries");
  return { message: "Time entry saved.", success: true };
}
