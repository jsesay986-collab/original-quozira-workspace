"use client";

import { Download, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

function subscribeToDisplayMode(onChange: () => void) {
  const mediaQuery = window.matchMedia("(display-mode: standalone)");
  mediaQuery.addEventListener("change", onChange);
  return () => mediaQuery.removeEventListener("change", onChange);
}

function isStandaloneDisplayMode() {
  return window.matchMedia("(display-mode: standalone)").matches;
}

export function PwaInstallButton() {
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [appInstalled, setAppInstalled] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const isStandalone = useSyncExternalStore(
    subscribeToDisplayMode,
    isStandaloneDisplayMode,
    () => false
  );

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setAppInstalled(true);
      setInstallPrompt(null);
      setShowInstructions(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  async function handleInstallClick() {
    if (!installPrompt) {
      setShowInstructions((visible) => !visible);
      return;
    }

    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    setInstallPrompt(null);
    if (outcome === "accepted") {
      setAppInstalled(true);
    }
  }

  if (isStandalone || appInstalled) {
    return null;
  }

  return (
    <div className="relative">
      <button
        aria-label="Install Quozira Workspace app"
        className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        onClick={handleInstallClick}
        title="Install app"
        type="button"
      >
        <Download aria-hidden="true" size={18} />
        <span className="hidden sm:inline">Install app</span>
      </button>
      {showInstructions && (
        <div
          className="absolute right-0 top-full z-50 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700 shadow-xl"
          role="status"
        >
          <div className="flex items-start justify-between gap-3">
            <p className="font-semibold text-slate-950">
              Install from your browser
            </p>
            <button
              aria-label="Close install instructions"
              className="grid size-7 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
              onClick={() => setShowInstructions(false)}
              type="button"
            >
              <X aria-hidden="true" size={16} />
            </button>
          </div>
          <p className="mt-2 leading-5">
            In your browser menu, choose <strong>Install app</strong> or{" "}
            <strong>Add to Home Screen</strong>. On iPhone or iPad, tap Share,
            then Add to Home Screen.
          </p>
        </div>
      )}
    </div>
  );
}
