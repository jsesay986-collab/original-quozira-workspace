"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type RealtimeState = "connecting" | "connected" | "disconnected";

export function ConnectRealtimeRefresh({
  children,
  conversationId,
}: {
  children: ReactNode;
  conversationId: string | null;
}) {
  const router = useRouter();
  const [state, setState] = useState<RealtimeState>("connecting");

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel(`connect-inbox:${conversationId ?? "all"}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "connect_conversations" },
        () => router.refresh()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "connect_messages",
          ...(conversationId
            ? { filter: `conversation_id=eq.${conversationId}` }
            : {}),
        },
        () => router.refresh()
      )
      .subscribe((status) => {
        setState(
          status === "SUBSCRIBED"
            ? "connected"
            : status === "CHANNEL_ERROR" || status === "TIMED_OUT"
              ? "disconnected"
              : "connecting"
        );
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [conversationId, router]);

  return (
    <>
      <p
        aria-live="polite"
        className={`mb-3 text-xs ${
          state === "connected"
            ? "text-emerald-700"
            : state === "disconnected"
              ? "text-amber-800"
              : "text-[var(--brand-muted)]"
        }`}
        role="status"
      >
        {state === "connected"
          ? "Live updates connected"
          : state === "disconnected"
            ? "Live updates unavailable. Refresh to see new messages."
            : "Connecting to live updates..."}
      </p>
      {children}
    </>
  );
}
