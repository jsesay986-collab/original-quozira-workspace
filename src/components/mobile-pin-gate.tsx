"use client";

import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { SecureStoragePlugin } from "capacitor-secure-storage-plugin";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from "react";
import { QuoziraLogo } from "@/components/quozira-logo";
import { QuoziraWordmark } from "@/components/quozira-wordmark";
import {
  createMobilePinVerifier,
  MOBILE_PIN_ENABLED_EVENT,
  getMobilePinStorageKeys,
  isValidMobilePin,
  verifyMobilePin,
} from "@/lib/mobile/pin-security";

const inactivityTimeoutMs = 15 * 60_000;
const maximumPinAttempts = 5;
const pinCooldownMs = 60_000;
const emptyAttempts: PinAttemptRecord = { failedAttempts: 0, blockedUntil: 0 };

type PinAttemptRecord = {
  failedAttempts: number;
  blockedUntil: number;
};

type PinGateStage = "checking" | "setup" | "locked" | "unlocked" | "error";

type MobilePinGateProps = {
  freshlyAuthenticatedMobileSession?: boolean;
  profileId: string;
  signOutAction: (formData: FormData) => void | Promise<void>;
  children: ReactNode;
};

export function MobilePinGate({
  freshlyAuthenticatedMobileSession = false,
  profileId,
  signOutAction,
  children,
}: MobilePinGateProps) {
  const isNative = useSyncExternalStore(
    subscribeToNothing,
    getNativePlatform,
    getServerSnapshot,
  );
  const platformReady = useSyncExternalStore(
    subscribeToNothing,
    getClientSnapshot,
    getServerSnapshot,
  );
  const [stage, setStage] = useState<PinGateStage>("checking");
  const [pin, setPin] = useState("");
  const [confirmationPin, setConfirmationPin] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [pinEnabled, setPinEnabled] = useState(false);
  const [blockedUntil, setBlockedUntil] = useState(0);
  const [clock, setClock] = useState(0);
  const [retryNumber, setRetryNumber] = useState(0);
  const signOutFormRef = useRef<HTMLFormElement>(null);
  const freshMobileLoginBypassRef = useRef(
    freshlyAuthenticatedMobileSession,
  );
  const keys = getMobilePinStorageKeys(profileId);

  useEffect(() => {
    if (!isNative) return;

    let disposed = false;
    async function initializePinGate() {
      try {
        if (!Capacitor.isPluginAvailable("SecureStoragePlugin")) {
          const appInfo = await App.getInfo();
          const buildNumber = Number.parseInt(appInfo.build, 10);
          if (!Number.isSafeInteger(buildNumber) || buildNumber >= 6) {
            throw new Error("Secure PIN storage is missing from this app build.");
          }

          if (!disposed) {
            setPinEnabled(false);
            setStage("unlocked");
          }
          return;
        }

        let storedKeys = (await SecureStoragePlugin.keys()).value;
        if (storedKeys.includes(keys.reset)) {
          const resetValue = await SecureStoragePlugin.get({ key: keys.reset });
          if (resetValue.value !== "reset") {
            throw new Error("The saved PIN reset request is invalid.");
          }

          await removeStoredKeys(storedKeys, [keys.pin, keys.attempts, keys.reset]);
          storedKeys = (await SecureStoragePlugin.keys()).value;
          if (storedKeys.includes(keys.reset)) {
            throw new Error("The saved app PIN could not be reset.");
          }
          if (!disposed) {
            setPinEnabled(false);
            setStage("setup");
            setMessage("");
          }
          return;
        }

        if (storedKeys.includes(keys.pin)) {
          if (!disposed) setPinEnabled(true);
          if (storedKeys.includes(keys.attempts)) {
            const attempts = await readPinAttempts(keys.attempts);
            if (!disposed && attempts.blockedUntil > Date.now()) {
              setBlockedUntil(attempts.blockedUntil);
            }
          }
          if (!disposed) {
            const shouldBypassPinPrompt = freshMobileLoginBypassRef.current;
            freshMobileLoginBypassRef.current = false;
            setStage(
              shouldBypassPinPrompt ? "unlocked" : "locked",
            );
          }
        } else {
          if (storedKeys.includes(keys.attempts)) {
            await SecureStoragePlugin.remove({ key: keys.attempts });
          }
          if (!disposed) {
            setPinEnabled(false);
            setStage("setup");
          }
        }
      } catch (error) {
        console.error("Unable to initialize the mobile app PIN.", error);
        if (!disposed) {
          setStage("error");
          setMessage(
            "The saved PIN data could not be read. Reset PIN access below, then sign in again.",
          );
        }
      }
    }

    void initializePinGate();
    return () => {
      disposed = true;
    };
  }, [
    isNative,
    keys.attempts,
    keys.pin,
    keys.reset,
    retryNumber,
  ]);

  useEffect(() => {
    if (!isNative) return;

    const handlePinEnabled = (event: Event) => {
      const { profileId: enabledProfileId } = (
        event as CustomEvent<{ profileId: string }>
      ).detail;
      if (enabledProfileId === profileId) setPinEnabled(true);
    };

    window.addEventListener(MOBILE_PIN_ENABLED_EVENT, handlePinEnabled);
    return () => {
      window.removeEventListener(MOBILE_PIN_ENABLED_EVENT, handlePinEnabled);
    };
  }, [isNative, profileId]);

  useEffect(() => {
    if (!isNative || !pinEnabled || stage !== "unlocked") return;

    let idleTimer: number | undefined;
    let appListener: { remove: () => Promise<void> } | undefined;
    let disposed = false;

    const lockApp = () => {
      setPin("");
      setMessage("");
      setStage("locked");
    };

    const resetIdleTimer = () => {
      if (idleTimer !== undefined) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(lockApp, inactivityTimeoutMs);
    };

    const activityEvents: (keyof WindowEventMap)[] = [
      "pointerdown",
      "keydown",
      "touchstart",
      "scroll",
    ];
    for (const eventName of activityEvents) {
      window.addEventListener(eventName, resetIdleTimer, { passive: true });
    }
    resetIdleTimer();

    void App.addListener("appStateChange", ({ isActive }) => {
      if (!isActive) {
        lockApp();
        return;
      }

      resetIdleTimer();
    })
      .then((listener) => {
        if (disposed) {
          void listener.remove().catch((error: unknown) => {
            console.error("Unable to remove the app-state listener.", error);
          });
          return;
        }
        appListener = listener;
      })
      .catch((error: unknown) => {
        console.error("Unable to register the mobile PIN app-state listener.", error);
      });

    return () => {
      disposed = true;
      if (idleTimer !== undefined) window.clearTimeout(idleTimer);
      for (const eventName of activityEvents) {
        window.removeEventListener(eventName, resetIdleTimer);
      }
      if (appListener) {
        void appListener.remove().catch((error: unknown) => {
          console.error("Unable to remove the app-state listener.", error);
        });
      }
    };
  }, [isNative, pinEnabled, stage]);

  useEffect(() => {
    if (stage !== "locked" || blockedUntil <= Date.now()) return;
    const updateClock = () => setClock(Date.now());
    const initialUpdate = window.setTimeout(updateClock, 0);
    const timer = window.setInterval(() => setClock(Date.now()), 1_000);
    return () => {
      window.clearTimeout(initialUpdate);
      window.clearInterval(timer);
    };
  }, [blockedUntil, stage]);

  async function handlePinSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setMessage("");
    if (stage !== "locked") return;
    if (!isValidMobilePin(pin)) {
      setMessage("Enter your six-digit app PIN.");
      return;
    }

    const currentTime = Date.now();
    if (blockedUntil > currentTime) {
      setMessage(
        `Too many attempts. Try again in ${Math.ceil((blockedUntil - currentTime) / 1_000)} seconds.`,
      );
      return;
    }

    setBusy(true);
    try {
      const storedVerifier = await SecureStoragePlugin.get({ key: keys.pin });
      const isCorrect = await verifyMobilePin(pin, storedVerifier.value);
      const storedKeys = (await SecureStoragePlugin.keys()).value;
      const previousAttempts = storedKeys.includes(keys.attempts)
        ? await readPinAttempts(keys.attempts)
        : emptyAttempts;

      if (isCorrect) {
        await SecureStoragePlugin.set({
          key: keys.attempts,
          value: JSON.stringify(emptyAttempts),
        });
        setPin("");
        setBlockedUntil(0);
        setStage("unlocked");
        return;
      }

      const failedAttempts =
        previousAttempts.blockedUntil > 0 ? 1 : previousAttempts.failedAttempts + 1;
      if (failedAttempts >= maximumPinAttempts) {
        const nextBlockedUntil = Date.now() + pinCooldownMs;
        await SecureStoragePlugin.set({
          key: keys.attempts,
          value: JSON.stringify({
            failedAttempts: 0,
            blockedUntil: nextBlockedUntil,
          } satisfies PinAttemptRecord),
        });
        setBlockedUntil(nextBlockedUntil);
        setMessage("Too many incorrect PIN attempts. Wait one minute and try again.");
      } else {
        await SecureStoragePlugin.set({
          key: keys.attempts,
          value: JSON.stringify({
            failedAttempts,
            blockedUntil: 0,
          } satisfies PinAttemptRecord),
        });
        setMessage(
          `Incorrect PIN. ${maximumPinAttempts - failedAttempts} attempts remaining.`,
        );
      }
      setPin("");
    } catch (error) {
      console.error("Unable to verify the mobile app PIN.", error);
      setMessage(
        "The app PIN could not be verified securely. Retry, or sign out and use your account password.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCreatePin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || stage !== "setup") return;
    setMessage("");

    if (!isValidMobilePin(pin)) {
      setMessage("Choose a PIN with exactly six digits.");
      return;
    }
    if (pin !== confirmationPin) {
      setMessage("The PINs do not match. Enter them again.");
      return;
    }

    setBusy(true);
    try {
      const storedKeys = (await SecureStoragePlugin.keys()).value;
      if (storedKeys.includes(keys.pin)) {
        setPinEnabled(true);
        setStage("locked");
        setMessage("A PIN is already saved for this account on this device.");
        return;
      }

      const verifier = await createMobilePinVerifier(pin);
      await SecureStoragePlugin.set({
        key: keys.attempts,
        value: JSON.stringify(emptyAttempts),
      });
      await SecureStoragePlugin.set({ key: keys.pin, value: verifier });
      window.dispatchEvent(
        new CustomEvent(MOBILE_PIN_ENABLED_EVENT, {
          detail: { profileId },
        }),
      );
      setPin("");
      setConfirmationPin("");
      setPinEnabled(true);
      setStage("unlocked");
    } catch (error) {
      console.error("Unable to create the mobile security PIN.", error);
      setMessage("The PIN could not be saved securely. Retry or continue without a PIN.");
    } finally {
      setBusy(false);
    }
  }

  async function signOutToResetPin() {
    if (busy) return;
    setBusy(true);
    let storageResetFailed = false;
    try {
      if (stage === "error") {
        // This plugin stores only PIN data, so clear all entries to recover corrupted records.
        await SecureStoragePlugin.clear();
      } else {
        await SecureStoragePlugin.set({ key: keys.reset, value: "reset" });
      }
    } catch (error) {
      storageResetFailed = true;
      console.error("Unable to reset mobile PIN storage; continuing with sign-out.", error);
    }

    try {
      const signOutForm = signOutFormRef.current;
      if (!signOutForm) {
        throw new Error("The password sign-in form is unavailable.");
      }
      if (storageResetFailed) {
        setMessage(
          "PIN storage could not be reset. Signing out so you can still use password sign-in.",
        );
      }
      signOutForm.requestSubmit();
    } catch (error) {
      console.error("Unable to sign out and reset mobile PIN access.", error);
      const detail = error instanceof Error ? error.message : String(error);
      setMessage(`PIN reset failed: ${detail}`);
      setBusy(false);
    }
  }

  const isUnlocked =
    platformReady && (!isNative || stage === "unlocked");
  const cooldownSeconds =
    clock === 0
      ? blockedUntil > 0
        ? 1
        : 0
      : Math.max(0, Math.ceil((blockedUntil - clock) / 1_000));

  return (
    <div
      data-mobile-pin-gate
      data-mobile-pin-unlocked={isUnlocked ? "true" : "false"}
    >
      <div data-mobile-pin-content>{children}</div>
      {isNative && !isUnlocked && (
        <main
          aria-busy={busy || stage === "checking"}
          aria-labelledby="mobile-pin-title"
          aria-modal="true"
          className="mobile-pin-screen"
          role="dialog"
        >
          <section className="mobile-pin-card">
            <div className="mb-6 flex items-center gap-3">
              <QuoziraLogo size={40} />
              <QuoziraWordmark className="h-8 w-[112px] object-contain object-left" />
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-slate-950" id="mobile-pin-title">
              {stage === "checking"
                ? "Preparing secure access"
                : stage === "error"
                  ? "PIN access unavailable"
                  : stage === "setup"
                    ? "Create your app PIN"
                    : "Welcome back"}
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              {stage === "checking"
                ? "Checking secure app access..."
                : stage === "error"
                  ? message
                  : stage === "setup"
                    ? "Create a six-digit PIN to unlock this app next time. Your account is already signed in."
                    : "Enter your six-digit app PIN to unlock your saved session."}
            </p>

            {stage === "setup" && (
              <form className="mt-6 space-y-4" onSubmit={handleCreatePin}>
                <div className="space-y-2">
                  <label className="block text-sm font-medium" htmlFor="mobile-app-pin-create">
                    Create six-digit PIN
                  </label>
                  <input
                    autoComplete="new-password"
                    className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-center text-xl tracking-[0.5em] text-slate-950 outline-none focus:border-[var(--brand-blue)] focus:ring-2 focus:ring-blue-100"
                    id="mobile-app-pin-create"
                    inputMode="numeric"
                    maxLength={6}
                    onChange={(event) => {
                      setPin(event.currentTarget.value.replace(/[^0-9]/g, "").slice(0, 6));
                      setMessage("");
                    }}
                    pattern="[0-9]{6}"
                    required
                    type="password"
                    value={pin}
                  />
                </div>
                <div className="space-y-2">
                  <label className="block text-sm font-medium" htmlFor="mobile-app-pin-confirm">
                    Confirm PIN
                  </label>
                  <input
                    autoComplete="new-password"
                    className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-center text-xl tracking-[0.5em] text-slate-950 outline-none focus:border-[var(--brand-blue)] focus:ring-2 focus:ring-blue-100"
                    id="mobile-app-pin-confirm"
                    inputMode="numeric"
                    maxLength={6}
                    onChange={(event) => {
                      setConfirmationPin(
                        event.currentTarget.value.replace(/[^0-9]/g, "").slice(0, 6),
                      );
                      setMessage("");
                    }}
                    pattern="[0-9]{6}"
                    required
                    type="password"
                    value={confirmationPin}
                  />
                </div>
                {message && (
                  <p className="text-sm text-red-700" role="alert">
                    {message}
                  </p>
                )}
                <button
                  className="min-h-12 w-full rounded-xl bg-[var(--brand-blue)] px-4 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={
                    busy ||
                    !isValidMobilePin(pin) ||
                    !isValidMobilePin(confirmationPin)
                  }
                  type="submit"
                >
                  {busy ? "Saving PIN..." : "Create PIN"}
                </button>
                <button
                  className="min-h-11 w-full text-sm font-medium text-slate-600 underline underline-offset-4 disabled:opacity-60"
                  disabled={busy}
                  onClick={() => {
                    setPin("");
                    setConfirmationPin("");
                    setStage("unlocked");
                  }}
                  type="button"
                >
                  Continue without a PIN
                </button>
              </form>
            )}

            {stage === "locked" && (
              <form className="mt-6 space-y-4" onSubmit={handlePinSubmit}>
                <div className="space-y-2">
                  <label className="block text-sm font-medium" htmlFor="mobile-app-pin">
                    App PIN
                  </label>
                  <input
                    autoComplete="off"
                    className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-center text-xl tracking-[0.5em] text-slate-950 outline-none focus:border-[var(--brand-blue)] focus:ring-2 focus:ring-blue-100"
                    id="mobile-app-pin"
                    inputMode="numeric"
                    maxLength={6}
                    name="pin"
                    onChange={(event) => {
                      setPin(event.currentTarget.value.replace(/[^0-9]/g, "").slice(0, 6));
                      setMessage("");
                    }}
                    pattern="[0-9]{6}"
                    required
                    type="password"
                    value={pin}
                  />
                </div>

                {message && (
                  <p className="text-sm text-red-700" role="alert">
                    {message}
                  </p>
                )}
                {cooldownSeconds > 0 && (
                  <p className="text-sm text-amber-800" role="status">
                    Try again in {cooldownSeconds} seconds.
                  </p>
                )}

                <button
                  className="min-h-12 w-full rounded-xl bg-[var(--brand-blue)] px-4 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={busy || cooldownSeconds > 0}
                  type="submit"
                >
                  {busy ? "Checking PIN..." : "Unlock Quozira"}
                </button>
              </form>
            )}

            {stage === "error" && (
              <button
                className="mt-6 min-h-11 w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700"
                onClick={() => {
                  setStage("checking");
                  setMessage("");
                  setRetryNumber((value) => value + 1);
                }}
                type="button"
              >
                Retry secure storage
              </button>
            )}

            {stage === "locked" && (
              <form action={signOutAction} className="mt-4" ref={signOutFormRef}>
                <button
                  className="min-h-11 w-full text-sm font-medium text-[var(--brand-blue)] underline underline-offset-4 disabled:opacity-60"
                  disabled={busy}
                  onClick={(event) => {
                    event.preventDefault();
                    void signOutToResetPin();
                  }}
                  type="button"
                >
                  Forgot your PIN? Sign out and use your password
                </button>
              </form>
            )}
            {stage === "error" && (
              <form action={signOutAction} className="mt-4" ref={signOutFormRef}>
                <button
                  className="min-h-11 w-full text-sm font-medium text-[var(--brand-blue)] underline underline-offset-4 disabled:opacity-60"
                  disabled={busy}
                  onClick={(event) => {
                    event.preventDefault();
                    void signOutToResetPin();
                  }}
                  type="button"
                >
                  {busy ? "Signing out..." : "Sign out and reset PIN access"}
                </button>
              </form>
            )}
          </section>
        </main>
      )}
    </div>
  );
}

function subscribeToNothing() {
  return () => {};
}

function getNativePlatform() {
  return Capacitor.isNativePlatform();
}

function getClientSnapshot() {
  return true;
}

function getServerSnapshot() {
  return false;
}

async function removeStoredKeys(existingKeys: string[], keysToRemove: string[]) {
  for (const key of keysToRemove) {
    if (existingKeys.includes(key)) {
      await SecureStoragePlugin.remove({ key });
    }
  }
}

async function readPinAttempts(key: string): Promise<PinAttemptRecord> {
  const { value } = await SecureStoragePlugin.get({ key });
  let stored: unknown;
  try {
    stored = JSON.parse(value);
  } catch {
    throw new Error("The saved app PIN attempt data is invalid.");
  }

  if (
    typeof stored !== "object" ||
    stored === null ||
    !("failedAttempts" in stored) ||
    typeof stored.failedAttempts !== "number" ||
    !Number.isSafeInteger(stored.failedAttempts) ||
    stored.failedAttempts < 0 ||
    stored.failedAttempts >= maximumPinAttempts ||
    !("blockedUntil" in stored) ||
    typeof stored.blockedUntil !== "number" ||
    !Number.isSafeInteger(stored.blockedUntil) ||
    stored.blockedUntil < 0
  ) {
    throw new Error("The saved app PIN attempt data is invalid.");
  }

  return {
    failedAttempts: stored.failedAttempts,
    blockedUntil: stored.blockedUntil,
  };
}
