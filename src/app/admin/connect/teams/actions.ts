"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { isConnectEnabled } from "@/lib/connect/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ConnectTeamsActionState = {
  message?: string;
  success?: boolean;
};

const memberSchema = z.object({
  workspaceId: z.uuid(),
  profileId: z.uuid(),
});

const removeMemberSchema = z.object({
  workspaceId: z.uuid(),
  memberId: z.uuid(),
});

function actionError(
  label: string,
  error: { code?: string; message: string }
): ConnectTeamsActionState {
  console.error(`[connect] ${label} failed`, {
    code: error.code,
    message: error.message,
  });
  if (error.code === "42501") {
    return {
      message:
        "The database denied this change. Apply the Connect workspace-member permissions migration in Supabase, then sign in again and retry.",
    };
  }
  if (error.code === "23505") {
    return { message: "This staff member is already assigned to that workspace." };
  }
  return { message: `${label} failed. Please try again.` };
}

export async function addConnectWorkspaceAgent(
  _previousState: ConnectTeamsActionState,
  formData: FormData
): Promise<ConnectTeamsActionState> {
  if (!isConnectEnabled()) {
    return { message: "QUOZIRA Connect is not enabled." };
  }

  const actor = await requireRole(["super_admin", "admin"]);
  const parsed = memberSchema.safeParse({
    workspaceId: formData.get("workspaceId"),
    profileId: formData.get("profileId"),
  });
  if (!parsed.success) {
    return { message: "Choose a valid workspace and active staff member." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: workspace, error: workspaceError } = await supabase
    .from("connect_workspaces")
    .select("id")
    .eq("id", parsed.data.workspaceId)
    .eq("active", true)
    .maybeSingle();
  if (workspaceError) return actionError("Checking the Connect workspace", workspaceError);
  if (!workspace) return { message: "That Connect workspace is not available." };

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", parsed.data.profileId)
    .eq("status", "active")
    .in("role", ["manager", "employee"])
    .maybeSingle();
  if (profileError) return actionError("Checking the staff member", profileError);
  if (!profile) {
    return { message: "Only active managers and employees can be added as agents." };
  }

  const { data: existingMember, error: memberLookupError } = await supabase
    .from("connect_workspace_members")
    .select("id, active")
    .eq("workspace_id", workspace.id)
    .eq("profile_id", profile.id)
    .maybeSingle();
  if (memberLookupError) {
    return actionError("Checking existing workspace access", memberLookupError);
  }

  if (existingMember?.active) {
    return { message: "This staff member already has access to that workspace." };
  }

  const result = existingMember
    ? await supabase
        .from("connect_workspace_members")
        .update({ active: true, member_role: "agent" })
        .eq("id", existingMember.id)
    : await supabase.from("connect_workspace_members").insert({
        workspace_id: workspace.id,
        profile_id: profile.id,
        member_role: "agent",
        active: true,
        created_by: actor.id,
      });

  if (result.error) return actionError("Adding the agent", result.error);

  revalidatePath("/admin/connect/teams");
  revalidatePath("/admin/connect/inbox");
  return { message: "Agent added to the workspace.", success: true };
}

export async function removeConnectWorkspaceAgent(
  _previousState: ConnectTeamsActionState,
  formData: FormData
): Promise<ConnectTeamsActionState> {
  if (!isConnectEnabled()) {
    return { message: "QUOZIRA Connect is not enabled." };
  }

  await requireRole(["super_admin", "admin"]);
  const parsed = removeMemberSchema.safeParse({
    workspaceId: formData.get("workspaceId"),
    memberId: formData.get("memberId"),
  });
  if (!parsed.success) {
    return { message: "Choose a valid workspace member." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("connect_workspace_members")
    .delete()
    .eq("id", parsed.data.memberId)
    .eq("workspace_id", parsed.data.workspaceId);
  if (error) return actionError("Removing workspace access", error);

  revalidatePath("/admin/connect/teams");
  revalidatePath("/admin/connect/inbox");
  return { message: "Agent access removed from the workspace.", success: true };
}
