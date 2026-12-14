"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaffProfile } from "@/lib/auth/guards";
import { isApprovalsEnabled } from "@/lib/approvals/availability";
import {
  approvalDecisionSchema,
  approvalRequestSchema,
  approvalRuleSchema,
  approvalRuleUpdateSchema,
  canManageApprovals,
} from "@/lib/approvals/engine";
import { formString } from "@/lib/finance/validation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const APPROVALS_PATH = "/admin/approvals";

function returnTo(message: string, kind: "success" | "error"): never {
  const query = new URLSearchParams({ message, kind });
  redirect(`${APPROVALS_PATH}?${query.toString()}`);
}

async function requireApprovalsAccess(requireManager = false) {
  if (!isApprovalsEnabled()) {
    returnTo(
      "Approvals are disabled until their database migration is applied and verified.",
      "error"
    );
  }
  const profile = await requireStaffProfile();
  if (requireManager && !canManageApprovals(profile.role)) {
    returnTo("Only managers and admins can perform this action.", "error");
  }
  const supabase = await createSupabaseServerClient();
  return { profile, supabase };
}

export async function createApprovalRequest(formData: FormData) {
  const { profile, supabase } = await requireApprovalsAccess();
  const parsed = approvalRequestSchema.safeParse({
    entity_type: formString(formData, "entity_type"),
    entity_id: formString(formData, "entity_id"),
    title: formString(formData, "title"),
    amount: formString(formData, "amount"),
    currency: formString(formData, "currency") || "USD",
  });

  if (!parsed.success) {
    returnTo(
      parsed.error.issues[0]?.message ?? "Invalid approval request.",
      "error"
    );
  }

  const { error } = await supabase.from("approval_requests").insert({
    entity_type: parsed.data.entity_type,
    entity_id: parsed.data.entity_id,
    title: parsed.data.title,
    amount: parsed.data.amount,
    currency: parsed.data.currency,
    requested_by: profile.id,
    created_by: profile.id,
  });

  if (error) {
    returnTo(error.message, "error");
  }

  revalidatePath(APPROVALS_PATH);
  returnTo("Approval request submitted.", "success");
}

export async function decideApprovalRequest(formData: FormData) {
  const { supabase } = await requireApprovalsAccess(true);
  const parsed = approvalDecisionSchema.safeParse({
    id: formString(formData, "id"),
    decision: formString(formData, "decision"),
    decision_note: formString(formData, "decision_note"),
  });

  if (!parsed.success) {
    returnTo(parsed.error.issues[0]?.message ?? "Invalid decision.", "error");
  }

  const { data: updated, error } = await supabase
    .from("approval_requests")
    .update({
      status: parsed.data.decision,
      decision_note: parsed.data.decision_note,
    })
    .eq("id", parsed.data.id)
    .eq("status", "pending")
    .select("id");

  if (error) {
    returnTo(error.message, "error");
  }
  if (!updated || updated.length === 0) {
    returnTo("This approval request was already decided.", "error");
  }

  revalidatePath(APPROVALS_PATH);
  returnTo(
    parsed.data.decision === "approved"
      ? "Approval request approved."
      : parsed.data.decision === "rejected"
        ? "Approval request rejected."
        : "Approval request cancelled.",
    "success"
  );
}

export async function cancelApprovalRequest(formData: FormData) {
  const { supabase } = await requireApprovalsAccess();
  const id = formString(formData, "id");

  if (!id) {
    returnTo("Missing approval request id.", "error");
  }

  const { data: updated, error } = await supabase
    .from("approval_requests")
    .update({ status: "cancelled" })
    .eq("id", id)
    .eq("status", "pending")
    .select("id");

  if (error) {
    returnTo(error.message, "error");
  }
  if (!updated || updated.length === 0) {
    returnTo("Only pending approval requests can be cancelled.", "error");
  }

  revalidatePath(APPROVALS_PATH);
  returnTo("Approval request cancelled.", "success");
}

function ruleValues(formData: FormData) {
  return {
    name: formString(formData, "name"),
    entity_type: formString(formData, "entity_type"),
    min_amount: formString(formData, "min_amount"),
    max_amount: formString(formData, "max_amount"),
    approver_role: formString(formData, "approver_role") || "manager",
    priority: formString(formData, "priority") || "100",
    is_active: formString(formData, "is_active"),
  };
}

async function requireRuleAdmin() {
  const { profile, supabase } = await requireApprovalsAccess(true);
  if (profile.role !== "super_admin" && profile.role !== "admin") {
    returnTo("Only admins can manage approval rules.", "error");
  }
  return { supabase };
}

export async function createApprovalRule(formData: FormData) {
  const { supabase } = await requireRuleAdmin();
  const parsed = approvalRuleSchema.safeParse(ruleValues(formData));

  if (!parsed.success) {
    returnTo(parsed.error.issues[0]?.message ?? "Invalid approval rule.", "error");
  }

  const { error } = await supabase.from("approval_rules").insert(parsed.data);

  if (error) {
    returnTo(error.message, "error");
  }

  revalidatePath(APPROVALS_PATH);
  returnTo("Approval rule created.", "success");
}

export async function updateApprovalRule(formData: FormData) {
  const { supabase } = await requireRuleAdmin();
  const parsed = approvalRuleUpdateSchema.safeParse({
    ...ruleValues(formData),
    id: formString(formData, "id"),
  });

  if (!parsed.success) {
    returnTo(parsed.error.issues[0]?.message ?? "Invalid approval rule.", "error");
  }

  const { id, ...values } = parsed.data;
  const { error } = await supabase
    .from("approval_rules")
    .update(values)
    .eq("id", id);

  if (error) {
    returnTo(error.message, "error");
  }

  revalidatePath(APPROVALS_PATH);
  returnTo("Approval rule updated.", "success");
}
