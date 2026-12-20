"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaffProfile } from "@/lib/auth/guards";
import { isConnectEnabled } from "@/lib/connect/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ConnectActionState = {
  message?: string;
  success?: boolean;
};

const messageSchema = z.object({
  conversationId: z.uuid(),
  content: z.string().trim().min(1, "Write a message before sending.").max(4000),
});

const conversationActionSchema = z.object({
  conversationId: z.uuid(),
  action: z.enum(["assign", "resolve", "reopen"]),
});

function safeActionError(
  label: string,
  error: { code?: string; message: string }
): ConnectActionState {
  if (error.code === "P0001") {
    return { message: error.message };
  }

  console.error(`[connect] ${label} failed`, {
    code: error.code,
    message: error.message,
  });
  return { message: `${label} failed. Please try again.` };
}

export async function sendConnectMessage(
  _previousState: ConnectActionState,
  formData: FormData
): Promise<ConnectActionState> {
  if (!isConnectEnabled()) {
    return { message: "QUOZIRA Connect is not enabled." };
  }

  await requireStaffProfile();
  const parsed = messageSchema.safeParse({
    conversationId: formData.get("conversationId"),
    content: formData.get("content"),
  });
  if (!parsed.success) {
    return {
      message: parsed.error.issues[0]?.message ?? "Check your message and try again.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("connect_send_agent_message", {
    target_conversation_id: parsed.data.conversationId,
    target_content: parsed.data.content,
  });
  if (error) return safeActionError("Sending message", error);
  if (!data) throw new Error("Connect did not return the saved message ID.");

  revalidatePath("/admin/connect");
  revalidatePath("/admin/connect/inbox");
  return { message: "Message sent.", success: true };
}

export async function updateConnectConversation(
  _previousState: ConnectActionState,
  formData: FormData
): Promise<ConnectActionState> {
  if (!isConnectEnabled()) {
    return { message: "QUOZIRA Connect is not enabled." };
  }

  await requireStaffProfile();
  const parsed = conversationActionSchema.safeParse({
    conversationId: formData.get("conversationId"),
    action: formData.get("action"),
  });
  if (!parsed.success) {
    return { message: "Choose a valid conversation action." };
  }

  const supabase = await createSupabaseServerClient();
  const { conversationId, action } = parsed.data;
  const result =
    action === "assign"
      ? await supabase.rpc("connect_assign_conversation_to_self", {
          target_conversation_id: conversationId,
        })
      : await supabase.rpc("connect_set_conversation_status", {
          target_conversation_id: conversationId,
          target_status: action === "resolve" ? "resolved" : "open",
        });

  if (result.error) {
    return safeActionError(
      action === "assign" ? "Assignment" : "Status update",
      result.error
    );
  }
  if (!result.data) {
    throw new Error("Connect did not confirm the requested conversation action.");
  }

  revalidatePath("/admin/connect");
  revalidatePath("/admin/connect/inbox");
  return {
    message:
      action === "assign"
        ? "Conversation assigned to you."
        : action === "resolve"
          ? "Conversation resolved."
          : "Conversation reopened.",
    success: true,
  };
}
