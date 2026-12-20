"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type VisitorMessage = {
  id: string;
  conversation_id: string;
  sender_type: "visitor";
  content: string;
};

function isVisitorMessage(payload: unknown): payload is { new: VisitorMessage } {
  if (typeof payload !== "object" || payload === null || !("new" in payload)) {
    return false;
  }
  const message = payload.new;
  if (typeof message !== "object" || message === null) return false;
  const row = message as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.conversation_id === "string" &&
    row.sender_type === "visitor" &&
    typeof row.content === "string"
  );
}

export function ConnectDesktopAlerts() {
  const router = useRouter();
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    "default"
  );
  const [alertSoundEnabled, setAlertSoundEnabled] = useState(false);
  const [status, setStatus] = useState("Connecting to live chat alerts...");
  const audioContext = useRef<AudioContext | null>(null);
  const seenMessages = useRef(new Set<string>());

  const playAlertSound = useCallback(() => {
    const context = audioContext.current;
    if (!context || context.state === "closed") return;

    if (context.state === "suspended") void context.resume();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(880, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.34);
  }, []);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel("connect-desktop-alerts")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "connect_messages" },
        (payload) => {
          if (!isVisitorMessage(payload) || seenMessages.current.has(payload.new.id)) {
            return;
          }
          seenMessages.current.add(payload.new.id);
          router.refresh();
          playAlertSound();

          if (
            "Notification" in window &&
            window.Notification.permission === "granted"
          ) {
            const notification = new window.Notification("New website chat", {
              body:
                payload.new.content.length > 180
                  ? `${payload.new.content.slice(0, 177)}...`
                  : payload.new.content,
              tag: `connect-message-${payload.new.id}`,
            });
            notification.onclick = () => {
              window.focus();
              router.push(
                `/admin/connect/inbox?conversation=${encodeURIComponent(payload.new.conversation_id)}`
              );
              notification.close();
            };
          }
        }
      )
      .subscribe((connectionState) => {
        if (connectionState === "CHANNEL_ERROR" || connectionState === "TIMED_OUT") {
          setStatus("Live chat alerts disconnected. Refresh Workspace to reconnect.");
        } else if (connectionState === "SUBSCRIBED") {
          setStatus("Live chat alerts are listening.");
        }
      });

    return () => {
      void supabase.removeChannel(channel);
      if (audioContext.current && audioContext.current.state !== "closed") {
        void audioContext.current.close();
      }
    };
  }, [playAlertSound, router]);

  async function enableAlerts() {
    try {
      const permissionPromise =
        "Notification" in window && window.Notification.permission === "default"
          ? window.Notification.requestPermission()
          : Promise.resolve(
              "Notification" in window
                ? window.Notification.permission
                : "unsupported"
            );
      const context = new AudioContext();
      audioContext.current = context;
      void context.resume();
      setAlertSoundEnabled(true);
      playAlertSound();

      if ("Notification" in window) {
        const nextPermission = await permissionPromise;
        if (
          nextPermission === "default" ||
          nextPermission === "granted" ||
          nextPermission === "denied"
        ) {
          setPermission(nextPermission);
        } else {
          setPermission("unsupported");
        }
        setStatus(
          nextPermission === "granted"
            ? "Desktop and sound alerts are enabled."
            : "Sound alerts are enabled. Allow browser notifications in your browser settings for desktop pop-ups."
        );
      } else {
        await permissionPromise;
        setPermission("unsupported");
        setStatus(
          "Sound alerts are enabled while Workspace is open. This browser does not support desktop notifications."
        );
      }
    } catch (error) {
      console.error("[connect] Could not enable chat alerts", error);
      setStatus("Chat alerts could not be enabled. Check your browser permissions.");
    }
  }

  const buttonLabel =
    permission === "granted" && alertSoundEnabled
      ? "Chat alerts enabled"
      : permission === "granted"
        ? "Enable alert sound"
        : "Enable chat alerts";

  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--brand-border)] bg-[var(--brand-card)] px-4 py-3">
      <p className="text-sm text-[var(--brand-muted)]" role="status" aria-live="polite">
        {status}
      </p>
      {!alertSoundEnabled && (
        <button
          className="min-h-10 rounded-lg border border-[var(--brand-border)] px-3 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--brand-surface)]"
          onClick={() => void enableAlerts()}
          type="button"
        >
          {buttonLabel}
        </button>
      )}
    </div>
  );
}
