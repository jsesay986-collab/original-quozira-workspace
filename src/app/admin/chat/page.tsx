import { Suspense } from "react";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { requireRole } from "@/lib/auth/guards";
import { isChatMessagesEnabled } from "@/lib/phase5/availability";
import { createChatSupabaseAdminClient } from "@/lib/phase5/chat";
import { StaffChatReplyForm } from "./reply-form";
import { LiveRefresh } from "@/components/live-refresh";

export const instant = false;

export const metadata = {
  title: "Website chat | Quozira Workspace",
};

interface ChatConversation {
  id: string;
  customer_name: string | null;
  status: "ai_handling" | "waiting_human" | "human_handling" | "closed";
  created_at: string;
  last_message_at: string | null;
}

interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_type: "customer" | "ai" | "agent" | "system";
  content: string;
  created_at: string;
}

export default function AdminChatPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading website chat...</p>}>
      <AdminChatContent />
    </Suspense>
  );
}

async function AdminChatContent() {
  await io();
  await requireRole(["super_admin", "admin"]);
  if (!isChatMessagesEnabled()) notFound();

  const chatSupabase = createChatSupabaseAdminClient();
  const { data: conversationsData, error: conversationsError } =
    await chatSupabase
      .from("chat_conversations")
      .select("id, customer_name, status, created_at, last_message_at")
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(50);

  if (conversationsError) throw conversationsError;

  const conversations = (conversationsData ?? []) as ChatConversation[];
  const conversationIds = conversations.map((conversation) => conversation.id);
  let messages: ChatMessage[] = [];

  if (conversationIds.length > 0) {
    const { data, error } = await chatSupabase
      .from("chat_messages")
      .select("id, conversation_id, sender_type, content, created_at")
      .in("conversation_id", conversationIds)
      .order("created_at", { ascending: false })
      .limit(2000);

    if (error) throw error;
    messages = ((data ?? []) as ChatMessage[]).reverse();
  }

  const messagesByConversation = new Map<string, ChatMessage[]>();
  for (const message of messages) {
    const thread = messagesByConversation.get(message.conversation_id) ?? [];
    thread.push(message);
    messagesByConversation.set(message.conversation_id, thread);
  }

  return (
    <div className="space-y-7">
      <LiveRefresh />
      <PageHeader
        eyebrow="Support"
        title="Website chat"
        description="Review conversations waiting for a person and reply to clients. Only Super Administrators and Administrators can access this inbox."
      />
      <p className="text-sm text-zinc-600">
        This page shows the latest 50 conversations. Refresh to load new messages; live push updates and agent assignment are not configured here.
        {" "}
        <Link className="font-medium underline" href="/admin/chat">
          Refresh inbox
        </Link>
      </p>

      {conversations.length === 0 ? (
        <EmptyState
          title="No website chat conversations"
          description="Conversations from the existing website chat will appear here when the integration is configured."
        />
      ) : (
        <ul className="space-y-5">
          {conversations.map((conversation) => {
            const thread = messagesByConversation.get(conversation.id) ?? [];
            const canReply =
              conversation.status === "waiting_human" ||
              conversation.status === "human_handling";

            return (
              <li key={conversation.id}>
                <Card className="space-y-5">
                  <header className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold">
                        {conversation.customer_name?.trim() || "Website visitor"}
                      </h2>
                      <time
                        className="mt-1 block text-xs text-zinc-500"
                        dateTime={conversation.last_message_at ?? conversation.created_at}
                      >
                        Last activity{" "}
                        {new Date(
                          conversation.last_message_at ?? conversation.created_at
                        ).toLocaleString()}
                      </time>
                    </div>
                    <StatusBadge status={conversation.status.replaceAll("_", " ")} />
                  </header>

                  <ol className="space-y-3">
                    {thread.map((message) => (
                      <li
                        className={`rounded-lg p-3 ${
                          message.sender_type === "agent"
                            ? "ml-4 bg-sky-50"
                            : "mr-4 bg-zinc-50"
                        }`}
                        key={message.id}
                      >
                        <div className="flex flex-wrap justify-between gap-2">
                          <p className="text-xs font-semibold text-zinc-700">
                            {message.sender_type === "agent"
                              ? "Quozira Support"
                              : message.sender_type === "customer"
                                ? "Website visitor"
                                : message.sender_type === "ai"
                                  ? "Quozira Assistant"
                                  : "Conversation update"}
                          </p>
                          <time
                            className="text-xs text-zinc-500"
                            dateTime={message.created_at}
                          >
                            {new Date(message.created_at).toLocaleString()}
                          </time>
                        </div>
                        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-zinc-700">
                          {message.content}
                        </p>
                      </li>
                    ))}
                    {thread.length === 0 && (
                      <li className="text-sm text-zinc-600">
                        No messages are available in this conversation.
                      </li>
                    )}
                  </ol>

                  {canReply ? (
                    <StaffChatReplyForm conversationId={conversation.id} />
                  ) : (
                    <p className="text-sm text-zinc-600">
                      This conversation is not currently waiting for a human reply.
                    </p>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
