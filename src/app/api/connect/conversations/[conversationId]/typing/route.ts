import { z } from "zod";
import { isConnectEnabled } from "@/lib/connect/availability";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireStaffProfile } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const requestSchema = z.object({ typing: z.boolean() }).strict();
const uuidSchema = z.uuid();

function jsonResponse(body: unknown, status: number) {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ conversationId: string }> }
) {
  if (!isConnectEnabled()) {
    return jsonResponse({ message: "QUOZIRA Connect is not enabled." }, 503);
  }

  const profile = await requireStaffProfile();
  const { conversationId } = await context.params;
  if (!uuidSchema.safeParse(conversationId).success) {
    return jsonResponse({ message: "Conversation not found." }, 404);
  }

  const body = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse({ message: "Invalid typing status." }, 400);
  }

  const supabase = await createSupabaseServerClient();
  const { data: conversation, error: conversationError } = await supabase
    .from("connect_conversations")
    .select("id, workspace_id, assigned_to, status")
    .eq("id", conversationId)
    .maybeSingle();
  if (conversationError) throw conversationError;
  if (!conversation) {
    return jsonResponse({ message: "Conversation not found." }, 404);
  }
  if (conversation.status === "resolved" || conversation.status === "archived") {
    return jsonResponse({ message: "Reopen the conversation to reply." }, 409);
  }

  const { data: isWorkspaceManager, error: managerError } = await supabase.rpc(
    "connect_can_manage_workspace",
    { target_workspace_id: conversation.workspace_id }
  );
  if (managerError) throw managerError;

  const { data: membership, error: membershipError } = await supabase
    .from("connect_workspace_members")
    .select("member_role")
    .eq("workspace_id", conversation.workspace_id)
    .eq("profile_id", profile.id)
    .eq("active", true)
    .maybeSingle();
  if (membershipError) throw membershipError;

  const canReply =
    profile.role === "super_admin" ||
    profile.role === "admin" ||
    isWorkspaceManager ||
    (membership !== null && membership.member_role !== "viewer");
  if (!canReply) {
    return jsonResponse(
      { message: "You do not have reply access to this workspace." },
      403
    );
  }

  if (
    conversation.assigned_to !== null &&
    conversation.assigned_to !== profile.id &&
    !isWorkspaceManager
  ) {
    return jsonResponse(
      { message: "This conversation is assigned to another agent." },
      403
    );
  }

  const now = new Date();
  const expiresAt = parsed.data.typing
    ? new Date(now.getTime() + 5_000).toISOString()
    : now.toISOString();
  const adminClient = createSupabaseAdminClient();
  const { error: typingError } = await adminClient
    .from("connect_typing_indicators")
    .upsert(
      {
        workspace_id: conversation.workspace_id,
        conversation_id: conversation.id,
        profile_id: profile.id,
        expires_at: expiresAt,
      },
      { onConflict: "conversation_id,profile_id" }
    );
  if (typingError) throw typingError;

  return jsonResponse({ ok: true }, 200);
}
