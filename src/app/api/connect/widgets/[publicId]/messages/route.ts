import { z } from "zod";
import { isConnectEnabled } from "@/lib/connect/availability";
import {
  createWidgetCorsHeaders,
  enforceWidgetRateLimit,
  getBearerToken,
  hashWidgetSessionToken,
  readBoundedJson,
  resolvePublicWidgetAccess,
  widgetJsonResponse,
} from "@/lib/connect/public-widget";
import {
  detectHumanRequest,
  generateGeminiReply,
} from "@/lib/connect/gemini";

const messageBodySchema = z.object({
  content: z.string().trim().min(1).max(4000),
  name: z.string().trim().max(200).optional(),
  email: z.union([z.string().trim().email().max(320), z.literal("")]).optional(),
});

async function getSession(
  access: Extract<
    Awaited<ReturnType<typeof resolvePublicWidgetAccess>>,
    { ok: true }
  >,
  request: Request
) {
  const token = getBearerToken(request);
  if (!token) return null;

  const { data, error } = await access.client
    .from("connect_widget_sessions")
    .select("id, visitor_id")
    .eq("widget_id", access.widget.id)
    .eq("token_hash", hashWidgetSessionToken(token))
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function OPTIONS(
  request: Request,
  context: { params: Promise<{ publicId: string }> }
) {
  if (!isConnectEnabled()) {
    return widgetJsonResponse({ message: "Website chat is unavailable." }, 503);
  }
  const { publicId } = await context.params;
  const access = await resolvePublicWidgetAccess(publicId, request);
  if (!access.ok) {
    return widgetJsonResponse({ message: access.message }, access.status);
  }
  return new Response(null, {
    status: 204,
    headers: createWidgetCorsHeaders(access.origin),
  });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ publicId: string }> }
) {
  if (!isConnectEnabled()) {
    return widgetJsonResponse({ message: "Website chat is unavailable." }, 503);
  }
  const { publicId } = await context.params;
  const access = await resolvePublicWidgetAccess(publicId, request);
  if (!access.ok) {
    return widgetJsonResponse({ message: access.message }, access.status);
  }

  const allowed = await enforceWidgetRateLimit(
    access.client,
    publicId,
    "poll",
    request,
    120,
    60
  );
  if (!allowed) {
    return widgetJsonResponse(
      { message: "Too many chat requests. Please wait a moment." },
      429,
      access.origin
    );
  }

  const session = await getSession(access, request);
  if (!session) {
    return widgetJsonResponse({ message: "Chat session expired." }, 401, access.origin);
  }

  const { data: conversation, error: conversationError } = await access.client
    .from("connect_conversations")
    .select("id, ai_state, assigned_to, handover_requested_at")
    .eq("workspace_id", access.widget.workspace_id)
    .eq("widget_id", access.widget.id)
    .eq("visitor_id", session.visitor_id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (conversationError) throw conversationError;
  if (!conversation) {
    const { data: created, error: createError } = await access.client
      .from("connect_conversations")
      .insert({
        workspace_id: access.widget.workspace_id,
        widget_id: access.widget.id,
        visitor_id: session.visitor_id,
        channel: "website",
        status: "open",
        ai_mode: "ai_first",
        subject: "Website chat",
      })
      .select("id")
      .single();
    if (createError) throw createError;
    const welcome =
      "Hello! Welcome to QUOZIRA customer support. I can help answer questions in English or French, or connect you with a human agent. How can I help?";
    await access.client.from("connect_messages").insert({
      workspace_id: access.widget.workspace_id,
      conversation_id: created.id,
      sender_type: "assistant",
      content: welcome,
      metadata: { source: "welcome" },
    });
    return widgetJsonResponse(
      {
        messages: [
          {
            id: "welcome",
            sender_type: "assistant",
            content: welcome,
            created_at: new Date().toISOString(),
          },
        ],
        agentTyping: false,
        aiState: "AI_ACTIVE",
      },
      200,
      access.origin
    );
  }

  const { data: messages, error: messagesError } = await access.client
    .from("connect_messages")
    .select("id, sender_type, content, created_at")
    .eq("workspace_id", access.widget.workspace_id)
    .eq("conversation_id", conversation.id)
    .in("sender_type", ["visitor", "agent", "assistant"])
    .order("created_at", { ascending: false })
    .limit(100);
  if (messagesError) throw messagesError;

  const { error: expiredTypingCleanupError } = await access.client
    .from("connect_typing_indicators")
    .delete()
    .eq("conversation_id", conversation.id)
    .lte("expires_at", new Date().toISOString());
  if (expiredTypingCleanupError) throw expiredTypingCleanupError;

  const { data: typingIndicators, error: typingError } = await access.client
    .from("connect_typing_indicators")
    .select("profile_id")
    .eq("workspace_id", access.widget.workspace_id)
    .eq("conversation_id", conversation.id)
    .gt("expires_at", new Date().toISOString());
  if (typingError) throw typingError;

  return widgetJsonResponse(
    {
      messages: messages.reverse(),
      agentTyping: typingIndicators.length > 0,
      aiState:
        conversation.ai_state === "HUMAN_ACTIVE" && conversation.assigned_to
          ? "HUMAN_ACTIVE"
          : conversation.ai_state ?? "AI_ACTIVE",
      handoverRequestedAt: conversation.handover_requested_at,
    },
    200,
    access.origin
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ publicId: string }> }
) {
  if (!isConnectEnabled()) {
    return widgetJsonResponse({ message: "Website chat is unavailable." }, 503);
  }
  const { publicId } = await context.params;
  const access = await resolvePublicWidgetAccess(publicId, request);
  if (!access.ok) {
    return widgetJsonResponse({ message: access.message }, access.status);
  }

  const allowed = await enforceWidgetRateLimit(
    access.client,
    publicId,
    "message",
    request,
    20,
    60
  );
  if (!allowed) {
    return widgetJsonResponse(
      { message: "Too many messages. Please wait a moment." },
      429,
      access.origin
    );
  }

  const session = await getSession(access, request);
  if (!session) {
    return widgetJsonResponse({ message: "Chat session expired." }, 401, access.origin);
  }

  const body = await readBoundedJson(request, 8192);
  if (!body.ok) {
    return widgetJsonResponse(
      { message: body.reason === "too_large" ? "Message request is too large." : "Invalid message." },
      body.reason === "too_large" ? 413 : 400,
      access.origin
    );
  }
  const parsed = messageBodySchema.safeParse(body.value);
  if (!parsed.success) {
    return widgetJsonResponse(
      { message: "Enter a message of up to 4,000 characters and a valid email address." },
      400,
      access.origin
    );
  }

  const name = parsed.data.name?.trim() || null;
  const email = parsed.data.email?.trim() || null;
  const { data: visitor, error: visitorError } = await access.client
    .from("connect_visitors")
    .select("id, full_name, email")
    .eq("workspace_id", access.widget.workspace_id)
    .eq("id", session.visitor_id)
    .single();
  if (visitorError) throw visitorError;

  const { data: activeConversation, error: conversationLookupError } =
    await access.client
      .from("connect_conversations")
      .select("id, customer_name, customer_email, ai_mode")
      .eq("workspace_id", access.widget.workspace_id)
      .eq("widget_id", access.widget.id)
      .eq("visitor_id", session.visitor_id)
      .in("status", ["open", "waiting", "pending"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
  if (conversationLookupError) throw conversationLookupError;

  let conversationId = activeConversation?.id;
  if (!conversationId) {
    const { data: newConversation, error: createConversationError } =
      await access.client
        .from("connect_conversations")
        .insert({
          workspace_id: access.widget.workspace_id,
          widget_id: access.widget.id,
          visitor_id: session.visitor_id,
          channel: "website",
          status: "waiting",
          ai_mode: "ai_first",
          subject: "Website chat",
          customer_name: name ?? visitor.full_name,
          customer_email: email ?? visitor.email,
        })
        .select("id")
        .single();
    if (createConversationError) throw createConversationError;
    conversationId = newConversation.id;
  } else {
    const { error: conversationUpdateError } = await access.client
      .from("connect_conversations")
      .update({
        status: "waiting",
        customer_name: name ?? activeConversation?.customer_name ?? visitor.full_name,
        customer_email: email ?? activeConversation?.customer_email ?? visitor.email,
      })
      .eq("id", conversationId);
    if (conversationUpdateError) throw conversationUpdateError;
  }

  if (name || email) {
    const { error: visitorUpdateError } = await access.client
      .from("connect_visitors")
      .update({
        full_name: name ?? visitor.full_name,
        email: email ?? visitor.email,
        last_seen_at: new Date().toISOString(),
      })
      .eq("id", session.visitor_id);
    if (visitorUpdateError) throw visitorUpdateError;
  }

  const { data: message, error: messageError } = await access.client
    .from("connect_messages")
    .insert({
      workspace_id: access.widget.workspace_id,
      conversation_id: conversationId,
      sender_type: "visitor",
      content: parsed.data.content,
    })
    .select("id, created_at")
    .single();
  if (messageError) throw messageError;

  const { data: conversationControl, error: controlError } = await access.client
    .from("connect_conversations")
    .select("id, ai_mode, ai_state, assigned_to")
    .eq("id", conversationId)
    .single();
  if (controlError) throw controlError;
  const conversationAiState =
    conversationControl.ai_state === "HUMAN_ACTIVE" && conversationControl.assigned_to
      ? "HUMAN_ACTIVE"
      : conversationControl.ai_state ?? "AI_ACTIVE";

  if (detectHumanRequest(parsed.data.content)) {
    let handoverUpdate = await access.client
      .from("connect_conversations")
      .update({
        status: "waiting",
        ai_mode: "human_only",
        ai_state: "WAITING_FOR_AGENT",
        escalation_reason: "Customer requested human assistance",
        handover_requested_at: new Date().toISOString(),
      })
      .eq("id", conversationId)
      .select("id")
      .maybeSingle();
    if (handoverUpdate.error) {
      handoverUpdate = await access.client
        .from("connect_conversations")
        .update({ status: "waiting", ai_mode: "human_only" })
        .eq("id", conversationId)
        .select("id")
        .maybeSingle();
    }
    if (handoverUpdate.error) throw handoverUpdate.error;
    if (!handoverUpdate.data) {
      return widgetJsonResponse(
        { message: "Human handover could not be confirmed. Please try again.", conversationId },
        503,
        access.origin
      );
    }
    await access.client.from("connect_messages").insert({
      workspace_id: access.widget.workspace_id,
      conversation_id: conversationId,
      sender_type: "system",
      content: "Human assistance has been requested. The conversation is waiting for an available agent.",
      metadata: { source: "handover", reason: "customer_request" },
    });
    return widgetJsonResponse(
      {
        conversationId,
        message,
        aiState: "WAITING_FOR_AGENT",
        handoverRequested: true,
      },
      201,
      access.origin
    );
  }

  let assistantText: string | null = null;
  if (conversationControl.ai_mode === "ai_first" && conversationAiState === "AI_ACTIVE") {
    const { data: history } = await access.client
      .from("connect_messages")
      .select("sender_type, content")
      .eq("conversation_id", conversationId)
      .in("sender_type", ["visitor", "assistant"])
      .order("created_at", { ascending: true })
      .limit(40);
    const language =
      /\b(bonjour|merci|français|je veux|bonjour|comment)\b/i.test(parsed.data.content) ? "fr" : "en";
    const ai = await generateGeminiReply({
      message: parsed.data.content,
      language,
      history: (history ?? [])
        .filter((item) => item.sender_type === "visitor" || item.sender_type === "assistant")
        .map((item) => ({
          role: item.sender_type === "visitor" ? ("user" as const) : ("assistant" as const),
          content: item.content,
        })),
    });
    if (ai.ok) {
      assistantText = ai.text;
      await access.client.from("connect_messages").insert({
        workspace_id: access.widget.workspace_id,
        conversation_id: conversationId,
        sender_type: "assistant",
        content: ai.text,
        metadata: { source: "gemini", model: process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite" },
      });
    } else {
      const unavailable =
        language === "fr"
          ? "Je ne peux pas répondre pour le moment en raison d'un problème technique. Vous pouvez demander à parler à un agent humain."
          : "I cannot answer right now because the AI support service is unavailable. You can request a human agent.";
      await access.client.from("connect_messages").insert({
        workspace_id: access.widget.workspace_id,
        conversation_id: conversationId,
        sender_type: "assistant",
        content: unavailable,
        metadata: { source: "ai_unavailable", error: ai.error },
      });
      assistantText = unavailable;
    }
  }

  return widgetJsonResponse(
    { conversationId, message, aiState: conversationAiState, assistantText },
    201,
    access.origin
  );
}
