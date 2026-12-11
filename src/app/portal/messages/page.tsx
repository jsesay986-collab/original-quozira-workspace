import { Suspense } from "react";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { requireAuthenticatedUser, requireClientProfile } from "@/lib/auth/guards";
import { isChatMessagesEnabled } from "@/lib/phase5/availability";
import { createChatSupabaseAdminClient } from "@/lib/phase5/chat";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { ChatMessageForm } from "./message-form";
import { LiveRefresh } from "@/components/live-refresh";

export const instant = false;

export const metadata = {
  title: "Messages | Quozira Workspace",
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

export default function PortalMessagesPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading messages...</p>}>
      <PortalMessagesContent />
    </Suspense>
  );
}

async function PortalMessagesContent() {
  await io();
  await requireClientProfile();
  if (!isChatMessagesEnabled()) notFound();

  const { user } = await requireAuthenticatedUser();
  if (!user.email || !user.email_confirmed_at) {
    throw new Error("A confirmed account email is required to load client messages.");
  }

  const chatSupabase = createChatSupabaseAdminClient();
  const { data: conversationsData, error: conversationsError } =
    await chatSupabase
      .from("chat_conversations")
      .select("id, customer_name, status, created_at, last_message_at")
      .ilike("customer_email", user.email)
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
    <div className="space-y-8">
      <LiveRefresh />
      <PageHeader
        eyebrow="Client Portal"
        title="Messages"
        description="Continue conversations started through the Quozira website chat. Support tickets remain available for trackable service issues."
      />

      {conversations.length === 0 ? (
        <EmptyState
          title="No website chat conversations found"
          description="Start a conversation using the chat widget on the Quozira website. It will appear here when the chat uses your confirmed account email."
        />
      ) : (
        <ul className="space-y-5">
          {conversations.map((conversation) => (
            <li key={conversation.id}>
              <Card className="space-y-5">
                <header className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold">
                      {conversation.customer_name?.trim() || "Website chat"}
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
                  {(messagesByConversation.get(conversation.id) ?? []).map(
                    (message) => (
                      <li
                        className={`rounded-lg p-3 ${
                          message.sender_type === "customer"
                            ? "ml-4 bg-sky-50"
                            : "mr-4 bg-zinc-50"
                        }`}
                        key={message.id}
                      >
                        <div className="flex flex-wrap justify-between gap-2">
                          <p className="text-xs font-semibold text-zinc-700">
                            {message.sender_type === "customer"
                              ? "You"
                              : message.sender_type === "agent"
                                ? "Quozira Support"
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
                    )
                  )}
                  {(messagesByConversation.get(conversation.id)?.length ?? 0) ===
                    0 && (
                    <li className="text-sm text-zinc-600">
                      No messages are available in this conversation.
                    </li>
                  )}
                </ol>
                <ChatMessageForm
                  conversationId={conversation.id}
                  disabled={conversation.status === "closed"}
                />
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
