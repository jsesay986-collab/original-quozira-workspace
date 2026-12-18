"use client";

import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";

export const NATIVE_BACK_EVENT = "quozira:android-back";

export function NativeAppMode() {
  const router = useRouter();
  const [showExitHint, setShowExitHint] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!Capacitor.isNativePlatform()) {
      root.classList.remove("native-app");
      return;
    }

    root.classList.add("native-app");
    return () => root.classList.remove("native-app");
  }, []);

  useEffect(() => {
    const updateConnection = () => setIsOffline(!navigator.onLine);
    updateConnection();
    window.addEventListener("online", updateConnection);
    window.addEventListener("offline", updateConnection);
    return () => {
      window.removeEventListener("online", updateConnection);
      window.removeEventListener("offline", updateConnection);
    };
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let disposed = false;
    let backListener: { remove: () => Promise<void> } | undefined;
    let lastRootBackAt = 0;
    let exitHintTimeout: number | undefined;

    const clearExitHintTimeout = () => {
      if (exitHintTimeout !== undefined) {
        window.clearTimeout(exitHintTimeout);
        exitHintTimeout = undefined;
      }
    };

    const hideExitHint = () => {
      clearExitHintTimeout();
      setShowExitHint(false);
    };

    const listenerPromise = App.addListener(
      "backButton",
      ({ canGoBack }) => {
        const backEvent = new Event(NATIVE_BACK_EVENT, { cancelable: true });
        if (!window.dispatchEvent(backEvent)) return;

        if (canGoBack) {
          lastRootBackAt = 0;
          hideExitHint();
          router.back();
          return;
        }

        const pathname = window.location.pathname;
        const homeHref = document
          .querySelector<HTMLElement>("[data-workspace-home]")
          ?.dataset.workspaceHome;
        if (homeHref && pathname !== homeHref) {
          lastRootBackAt = 0;
          hideExitHint();
          router.replace(homeHref);
          return;
        }
        if (!homeHref && pathname !== "/" && pathname !== "/login") {
          lastRootBackAt = 0;
          hideExitHint();
          router.replace("/login");
          return;
        }

        const now = Date.now();
        if (now - lastRootBackAt < 2_000) {
          hideExitHint();
          void App.exitApp().catch((error: unknown) => {
            console.error("Unable to exit the Quozira app.", error);
          });
          return;
        }

        lastRootBackAt = now;
        setShowExitHint(true);
        exitHintTimeout = window.setTimeout(() => {
          lastRootBackAt = 0;
          exitHintTimeout = undefined;
          setShowExitHint(false);
        }, 2_000);
      },
    );

    void listenerPromise
      .then((listener) => {
        if (disposed) {
          void listener.remove().catch((error: unknown) => {
            console.error("Unable to remove the Android back listener.", error);
          });
          return;
        }
        backListener = listener;
      })
      .catch((error: unknown) => {
        console.error("Unable to register Android back navigation.", error);
      });

    return () => {
      disposed = true;
      clearExitHintTimeout();
      if (backListener) {
        void backListener.remove().catch((error: unknown) => {
          console.error("Unable to remove the Android back listener.", error);
        });
      }
    };
  }, [router]);

  return (
    <>
      {isOffline && (
        <div className="native-app-notice" role="status">
          <span>No internet connection. Reconnect and try again.</span>
          <button onClick={() => window.location.reload()} type="button">
            Retry
          </button>
        </div>
      )}
      {showExitHint && (
        <div className="native-app-notice" role="status">
          Press Back again to exit
        </div>
      )}
    </>
  );
}
