import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { LocalDateTime } from "@/components/local-date-time";
import { requireStaffProfile } from "@/lib/auth/guards";
import { isConnectEnabled } from "@/lib/connect/availability";
import type { ConnectConversationStatus } from "@/lib/supabase/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ConnectConversationControls } from "../conversation-controls";
import { ConnectRealtimeRefresh } from "../realtime-refresh";
import { ConnectReplyForm } from "../reply-form";

export const instant = false;

export const metadata = {
  title: "Live Inbox | QUOZIRA Connect",
};

type InboxSearchParams = {
  conversation?: string | string[];
  status?: string | string[];
};

const statuses = [
  "open",
  "waiting",
  "pending",
  "resolved",
  "archived",
] as const satisfies readonly ConnectConversationStatus[];
const statusSet = new Set<string>(statuses);
const conversationIdSchema = z.uuid();

function isConversationStatus(value: string): value is ConnectConversationStatus {
  return statusSet.has(value);
}

function inboxHref(status: string | null, conversationId?: string) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (conversationId) params.set("conversation", conversationId);
  const query = params.toString();
  return query ? `/admin/connect/inbox?${query}` : "/admin/connect/inbox";
}

export default async function ConnectInboxPage({
  searchParams,
}: {
  searchParams: Promise<InboxSearchParams>;
}) {
  if (!isConnectEnabled()) notFound();

  const profile = await requireStaffProfile();
  const params = await searchParams;
  const requestedStatus =
    typeof params.status === "string" && isConversationStatus(params.status)
      ? params.status
      : null;
  const requestedConversation =
    typeof params.conversation === "string" &&
    conversationIdSchema.safeParse(params.conversation).success
      ? params.conversation
      : null;
  const supabase = await createSupabaseServerClient();
  let conversationsQuery = supabase
    .from("connect_conversations")
    .select(
      "id, workspace_id, widget_id, visitor_id, channel, status, ai_mode, priority, subject, customer_name, customer_email, customer_phone, assigned_to, last_message_at, last_message_preview, first_response_at, resolved_at, created_at, updated_at"
    )
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(80);

  if (requestedStatus) {
    conversationsQuery = conversationsQuery.eq("status", requestedStatus);
  }

  const { data: conversations, error: conversationsError } =
    await conversationsQuery;
  if (conversationsError) throw conversationsError;

  const selectedConversation =
    conversations.find((conversation) => conversation.id === requestedConversation) ??
    conversations[0] ??
    null;

  let messages: {
    id: string;
    sender_type: string;
    sender_id: string | null;
    content: string;
    created_at: string;
  }[] = [];

  if (selectedConversation) {
    const { data, error } = await supabase
      .from("connect_messages")
      .select("id, sender_type, sender_id, content, created_at")
      .eq("workspace_id", selectedConversation.workspace_id)
      .eq("conversation_id", selectedConversation.id)
      .order("created_at", { ascending: true })
      .limit(500);
    if (error) throw error;
    messages = data;
  }

  return (
    <ConnectRealtimeRefresh conversationId={selectedConversation?.id ?? null}>
      <div className="space-y-6">
        <PageHeader
          eyebrow="QUOZIRA Connect"
          title="Live Inbox"
          description="Review and respond to conversations in workspaces you are authorised to access."
        />

        <nav
          aria-label="Filter conversations by status"
          className="flex flex-wrap gap-2"
        >
          <FilterLink
            active={requestedStatus === null}
            href={inboxHref(null)}
            label="All"
          />
          {statuses.map((status) => (
            <FilterLink
              active={requestedStatus === status}
              href={inboxHref(status)}
              key={status}
              label={status.replaceAll("_", " ")}
            />
          ))}
        </nav>

        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(17rem,0.8fr)_minmax(0,1.5fr)]">
          <Card className="min-w-0 p-0">
            <h2 className="border-b border-[var(--brand-border)] px-4 py-3 text-sm font-semibold">
              Conversations ({conversations.length})
            </h2>
            {conversations.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="No conversations here yet"
                  description="Conversations from configured Connect channels will appear in this list."
                />
              </div>
            ) : (
              <ul className="max-h-[70vh] divide-y divide-[var(--brand-border)] overflow-y-auto">
                {conversations.map((conversation) => {
                  const selected = conversation.id === selectedConversation?.id;
                  return (
                    <li key={conversation.id}>
                      <Link
                        aria-current={selected ? "true" : undefined}
                        className={`block min-w-0 px-4 py-3 transition-colors hover:bg-[var(--brand-surface)] ${
                          selected ? "bg-[var(--brand-surface)]" : ""
                        }`}
                        href={inboxHref(requestedStatus, conversation.id)}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="truncate text-sm font-semibold">
                            {conversation.customer_name?.trim() ||
                              conversation.customer_email ||
                              "Website visitor"}
                          </span>
                          <StatusBadge
                            status={conversation.status.replaceAll("_", " ")}
                          />
                        </div>
                        <p className="mt-1 truncate text-sm text-[var(--brand-muted)]">
                          {conversation.last_message_preview || conversation.subject || "No messages yet"}
                        </p>
                        <div className="mt-2 flex items-center justify-between gap-2 text-xs text-[var(--brand-muted)]">
                          <span className="capitalize">{conversation.channel}</span>
                          {conversation.last_message_at && (
                            <LocalDateTime value={conversation.last_message_at} />
                          )}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card className="flex min-h-[32rem] min-w-0 flex-col">
            {!selectedConversation ? (
              <EmptyState
                title="Select a conversation"
                description="Choose a conversation from the inbox to review its messages."
              />
            ) : (
              <>
                <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--brand-border)] pb-4">
                  <div className="min-w-0">
                    <h2 className="truncate text-lg font-semibold">
                      {selectedConversation.customer_name?.trim() ||
                        selectedConversation.customer_email ||
                        "Website visitor"}
                    </h2>
                    <p className="mt-1 text-sm text-[var(--brand-muted)]">
                      {selectedConversation.subject || selectedConversation.channel}
                      {selectedConversation.assigned_to
                        ? " · Assigned"
                        : " · Unassigned"}
                    </p>
                  </div>
                  <ConnectConversationControls
                    assignedTo={selectedConversation.assigned_to}
                    conversationId={selectedConversation.id}
                    currentProfileId={profile.id}
                    status={selectedConversation.status}
                  />
                </header>

                <ol
                  aria-label="Conversation messages"
                  aria-live="polite"
                  className="my-4 min-h-0 flex-1 space-y-3 overflow-y-auto"
                >
                  {messages.map((message) => {
                    const internalNote = message.sender_type === "internal_note";
                    const fromAgent = message.sender_type === "agent";
                    const senderLabel =
                      message.sender_type === "agent"
                        ? "Agent"
                        : message.sender_type === "assistant"
                          ? "Virtual assistant"
                          : message.sender_type === "internal_note"
                            ? "Internal note"
                            : message.sender_type === "system"
                              ? "Conversation update"
                              : "Visitor";
                    return (
                      <li
                        className={`max-w-[90%] rounded-xl p-3 ${
                          internalNote
                            ? "mx-auto border border-amber-200 bg-amber-50"
                            : fromAgent
                              ? "ml-auto bg-[var(--brand-navy)] text-white"
                              : "mr-auto bg-[var(--brand-surface)]"
                        }`}
                        key={message.id}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p
                            className={`text-xs font-semibold ${
                              fromAgent ? "text-white/80" : "text-[var(--brand-muted)]"
                            }`}
                          >
                            {senderLabel}
                          </p>
                          <span
                            className={`text-xs ${
                              fromAgent ? "text-white/70" : "text-[var(--brand-muted)]"
                            }`}
                          >
                            <LocalDateTime value={message.created_at} />
                          </span>
                        </div>
                        <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">
                          {message.content}
                        </p>
                      </li>
                    );
                  })}
                  {messages.length === 0 && (
                    <li className="text-sm text-[var(--brand-muted)]">
                      No messages are available in this conversation yet.
                    </li>
                  )}
                </ol>

                {selectedConversation.status === "resolved" ||
                selectedConversation.status === "archived" ? (
                  <p className="border-t border-[var(--brand-border)] pt-4 text-sm text-[var(--brand-muted)]">
                    Reopen this conversation before sending another reply.
                  </p>
                ) : (
                  <div className="border-t border-[var(--brand-border)] pt-4">
                    <ConnectReplyForm conversationId={selectedConversation.id} />
                  </div>
                )}
              </>
            )}
          </Card>
        </div>
      </div>
    </ConnectRealtimeRefresh>
  );
}

function FilterLink({
  active,
  href,
  label,
}: {
  active: boolean;
  href: string;
  label: string;
}) {
  return (
    <Link
      aria-current={active ? "page" : undefined}
      className={`rounded-full border px-3 py-1.5 text-sm font-medium capitalize transition-colors ${
        active
          ? "border-[var(--brand-navy)] bg-[var(--brand-navy)] text-white"
          : "border-[var(--brand-border)] bg-[var(--brand-card)] text-[var(--foreground)] hover:bg-[var(--brand-surface)]"
      }`}
      href={href}
    >
      {label}
    </Link>
  );
}
