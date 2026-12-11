"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/auth/audit";
import { requireRole } from "@/lib/auth/guards";
import { isChatMessagesEnabled } from "@/lib/phase5/availability";
import { createChatSupabaseAdminClient } from "@/lib/phase5/chat";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type StaffChatActionState = {
  message?: string;
  success?: boolean;
};

const replySchema = z.object({
  conversationId: z.uuid(),
  content: z.string().trim().min(1, "Write a message before sending.").max(4000),
});

export async function replyToWebsiteChat(
  _previousState: StaffChatActionState,
  formData: FormData
): Promise<StaffChatActionState> {
  if (!isChatMessagesEnabled()) {
    return { message: "Website chat is not configured in this environment." };
  }

  const actor = await requireRole(["super_admin", "admin"]);
  const parsed = replySchema.safeParse({
    conversationId: formData.get("conversationId"),
    content: formData.get("content"),
  });
  if (!parsed.success) {
    return {
      message: parsed.error.issues[0]?.message ?? "Check your reply and try again.",
    };
  }

  const chatSupabase = createChatSupabaseAdminClient();
  const { data: conversation, error: lookupError } = await chatSupabase
    .from("chat_conversations")
    .select("id, status")
    .eq("id", parsed.data.conversationId)
    .maybeSingle();

  if (lookupError) throw lookupError;
  if (
    !conversation ||
    (conversation.status !== "waiting_human" &&
      conversation.status !== "human_handling")
  ) {
    return {
      message:
        "This conversation is no longer waiting for a staff reply. Refresh the inbox before replying.",
    };
  }

  const { error: insertError } = await chatSupabase
    .from("chat_messages")
    .insert({
      conversation_id: conversation.id,
      sender_type: "agent",
      sender_agent_id: null,
      content: parsed.data.content,
    });

  if (insertError) throw insertError;

  const { data: updated, error: updateError } = await chatSupabase
    .from("chat_conversations")
    .update({
      status: "human_handling",
      last_message_at: new Date().toISOString(),
    })
    .eq("id", conversation.id)
    .eq("status", conversation.status)
    .select("id")
    .maybeSingle();

  if (updateError) {
    throw new Error(
      `Your reply was sent, but the conversation status could not be updated: ${updateError.message}`
    );
  }
  if (!updated) {
    revalidatePath("/admin/chat");
    revalidatePath("/portal/messages");
    return {
      message:
        "Your reply was sent, but the conversation changed at the same time. Refresh the inbox to confirm its status.",
    };
  }

  const workspaceSupabase = await createSupabaseServerClient();
  await recordAuditEvent(
    workspaceSupabase,
    {
      actor_id: actor.id,
      action: "website_chat.reply_sent",
      entity_type: "chat_conversation",
      entity_id: conversation.id,
      new_data: { status: "human_handling" },
    },
    createSupabaseAdminClient()
  );

  revalidatePath("/admin/chat");
  revalidatePath("/portal/messages");
  return { message: "Reply sent.", success: true };
}
