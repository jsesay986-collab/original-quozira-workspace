"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuthenticatedUser, requireClientProfile } from "@/lib/auth/guards";
import { isChatMessagesEnabled } from "@/lib/phase5/availability";
import { createChatSupabaseAdminClient } from "@/lib/phase5/chat";

const replySchema = z.object({
  conversationId: z.uuid(),
  content: z.string().trim().min(1, "Write a message before sending.").max(4000),
});

export type ChatMessageActionState = {
  message?: string;
  success?: boolean;
};

export async function replyToChatConversation(
  _previousState: ChatMessageActionState,
  formData: FormData
): Promise<ChatMessageActionState> {
  if (!isChatMessagesEnabled()) {
    return { message: "Client chat is not configured in this environment." };
  }

  await requireClientProfile();
  const { user } = await requireAuthenticatedUser();
  if (!user.email || !user.email_confirmed_at) {
    return {
      message: "Confirm your account email before replying to a chat.",
    };
  }

  const parsed = replySchema.safeParse({
    conversationId: formData.get("conversationId"),
    content: formData.get("content"),
  });
  if (!parsed.success) {
    return {
      message: parsed.error.issues[0]?.message ?? "Check your message and try again.",
    };
  }

  const chatSupabase = createChatSupabaseAdminClient();
  const { data: conversation, error: conversationError } = await chatSupabase
    .from("chat_conversations")
    .select("id, status")
    .eq("id", parsed.data.conversationId)
    .ilike("customer_email", user.email)
    .maybeSingle();

  if (conversationError) throw conversationError;
  if (!conversation || conversation.status === "closed") {
    return { message: "This conversation is unavailable for replies." };
  }

  const { error: messageError } = await chatSupabase
    .from("chat_messages")
    .insert({
      conversation_id: conversation.id,
      sender_type: "customer",
      sender_agent_id: null,
      content: parsed.data.content,
    });

  if (messageError) throw messageError;

  const { data: updated, error: timestampError } = await chatSupabase
    .from("chat_conversations")
    .update({ last_message_at: new Date().toISOString() })
    .eq("id", conversation.id)
    .ilike("customer_email", user.email)
    .neq("status", "closed")
    .select("id")
    .maybeSingle();

  if (timestampError) {
    throw new Error(
      `Your message was saved, but the conversation activity could not be updated: ${timestampError.message}`
    );
  }
  if (!updated) {
    throw new Error(
      "Your message was saved, but the conversation closed before its activity could be updated."
    );
  }

  revalidatePath("/portal/messages");
  return { message: "Message sent.", success: true };
}
