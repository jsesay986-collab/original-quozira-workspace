"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaffProfile } from "@/lib/auth/guards";
import { isHrLeaveEnabled } from "@/lib/hr/leave-availability";
import {
  canManageLeave,
  leaveRequestSchema,
  leaveReviewSchema,
  leaveTypeSchema,
  leaveTypeUpdateSchema,
} from "@/lib/hr/leave";
import { formString } from "@/lib/finance/validation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const LEAVE_PATH = "/admin/hr/leave";

function returnTo(message: string, kind: "success" | "error"): never {
  const query = new URLSearchParams({ message, kind });
  redirect(`${LEAVE_PATH}?${query.toString()}`);
}

async function requireLeaveAccess(requireManager = false) {
  if (!isHrLeaveEnabled()) {
    returnTo(
      "Leave management is disabled until its database migration is applied and verified.",
      "error"
    );
  }
  const profile = await requireStaffProfile();
  if (requireManager && !canManageLeave(profile.role)) {
    returnTo("Only managers and admins can perform this action.", "error");
  }
  const supabase = await createSupabaseServerClient();
  return { profile, supabase };
}

function inclusiveDays(startDate: string, endDate: string): number {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000) + 1;
}

export async function requestLeave(formData: FormData) {
  const { profile, supabase } = await requireLeaveAccess();
  const manager = canManageLeave(profile.role);
  const parsed = leaveRequestSchema.safeParse({
    employee_id: manager
      ? formString(formData, "employee_id") || profile.id
      : profile.id,
    leave_type_id: formString(formData, "leave_type_id"),
    start_date: formString(formData, "start_date"),
    end_date: formString(formData, "end_date"),
    reason: formString(formData, "reason"),
  });

  if (!parsed.success) {
    returnTo(parsed.error.issues[0]?.message ?? "Invalid leave request.", "error");
  }

  const { error } = await supabase.from("leave_requests").insert({
    employee_id: parsed.data.employee_id,
    leave_type_id: parsed.data.leave_type_id,
    start_date: parsed.data.start_date,
    end_date: parsed.data.end_date,
    days: inclusiveDays(parsed.data.start_date, parsed.data.end_date),
    reason: parsed.data.reason,
    created_by: profile.id,
  });

  if (error) {
    returnTo(error.message, "error");
  }

  revalidatePath(LEAVE_PATH);
  returnTo("Leave request submitted.", "success");
}

export async function cancelLeaveRequest(formData: FormData) {
  const { supabase } = await requireLeaveAccess();
  const id = formString(formData, "id");

  if (!id) {
    returnTo("Missing leave request id.", "error");
  }

  const { data: updated, error } = await supabase
    .from("leave_requests")
    .update({ status: "cancelled" })
    .eq("id", id)
    .eq("status", "pending")
    .select("id");

  if (error) {
    returnTo(error.message, "error");
  }
  if (!updated || updated.length === 0) {
    returnTo("Only pending leave requests can be cancelled.", "error");
  }

  revalidatePath(LEAVE_PATH);
  returnTo("Leave request cancelled.", "success");
}

export async function reviewLeaveRequest(formData: FormData) {
  const { supabase } = await requireLeaveAccess(true);
  const parsed = leaveReviewSchema.safeParse({
    id: formString(formData, "id"),
    decision: formString(formData, "decision"),
    review_note: formString(formData, "review_note"),
  });

  if (!parsed.success) {
    returnTo(parsed.error.issues[0]?.message ?? "Invalid review.", "error");
  }

  const { data: updated, error } = await supabase
    .from("leave_requests")
    .update({
      status: parsed.data.decision,
      review_note: parsed.data.review_note,
    })
    .eq("id", parsed.data.id)
    .eq("status", "pending")
    .select("id");

  if (error) {
    returnTo(error.message, "error");
  }
  if (!updated || updated.length === 0) {
    returnTo("This leave request was already decided.", "error");
  }

  revalidatePath(LEAVE_PATH);
  returnTo(
    parsed.data.decision === "approved"
      ? "Leave request approved."
      : "Leave request rejected.",
    "success"
  );
}

export async function createLeaveType(formData: FormData) {
  const { supabase } = await requireLeaveAccess(true);
  const parsed = leaveTypeSchema.safeParse({
    name: formString(formData, "name"),
    is_paid: formString(formData, "is_paid"),
    default_entitlement_days: formString(formData, "default_entitlement_days"),
    is_active: formString(formData, "is_active"),
  });

  if (!parsed.success) {
    returnTo(parsed.error.issues[0]?.message ?? "Invalid leave type.", "error");
  }

  const { error } = await supabase.from("leave_types").insert(parsed.data);

  if (error) {
    returnTo(error.message, "error");
  }

  revalidatePath(LEAVE_PATH);
  returnTo("Leave type created.", "success");
}

export async function updateLeaveType(formData: FormData) {
  const { supabase } = await requireLeaveAccess(true);
  const parsed = leaveTypeUpdateSchema.safeParse({
    id: formString(formData, "id"),
    name: formString(formData, "name"),
    is_paid: formString(formData, "is_paid"),
    default_entitlement_days: formString(formData, "default_entitlement_days"),
    is_active: formString(formData, "is_active"),
  });

  if (!parsed.success) {
    returnTo(parsed.error.issues[0]?.message ?? "Invalid leave type.", "error");
  }

  const { id, ...values } = parsed.data;
  const { error } = await supabase
    .from("leave_types")
    .update(values)
    .eq("id", id);

  if (error) {
    returnTo(error.message, "error");
  }

  revalidatePath(LEAVE_PATH);
  returnTo("Leave type updated.", "success");
}
