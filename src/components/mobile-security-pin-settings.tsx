"use client";

import { Capacitor } from "@capacitor/core";
import { SecureStoragePlugin } from "capacitor-secure-storage-plugin";
import {
  useEffect,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { Card } from "@/components/ui";
import {
  createMobilePinVerifier,
  getMobilePinStorageKeys,
  isValidMobilePin,
  MOBILE_PIN_ENABLED_EVENT,
} from "@/lib/mobile/pin-security";

type SettingsStatus = "checking" | "disabled" | "enabled" | "unavailable" | "error";

export function MobileSecurityPinSettings({ profileId }: { profileId: string }) {
  const isNative = useSyncExternalStore(
    subscribeToNothing,
    getNativePlatform,
    getServerSnapshot,
  );
  const [status, setStatus] = useState<SettingsStatus>("checking");
  const [isCreating, setIsCreating] = useState(false);
  const [pin, setPin] = useState("");
  const [confirmationPin, setConfirmationPin] = useState("");
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const keys = getMobilePinStorageKeys(profileId);

  useEffect(() => {
    if (!isNative) return;

    let cancelled = false;
    async function readPinStatus(): Promise<SettingsStatus> {
      if (!Capacitor.isPluginAvailable("SecureStoragePlugin")) {
        return "unavailable";
      }

      const storedKeys = (await SecureStoragePlugin.keys()).value;
      return storedKeys.includes(keys.pin) ? "enabled" : "disabled";
    }

    void readPinStatus()
      .then((nextStatus) => {
        if (!cancelled) setStatus(nextStatus);
      })
      .catch((error: unknown) => {
        console.error("Unable to read mobile PIN status.", error);
        if (!cancelled) setStatus("error");
      });

    return () => {
      cancelled = true;
    };
  }, [isNative, keys.pin]);

  if (!isNative) return null;

  async function handleCreatePin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    setMessage("");

    if (!isValidMobilePin(pin)) {
      setMessage("Choose a PIN with exactly six digits.");
      return;
    }
    if (pin !== confirmationPin) {
      setMessage("The PINs do not match. Enter them again.");
      return;
    }

    setIsSaving(true);
    try {
      const storedKeys = (await SecureStoragePlugin.keys()).value;
      if (storedKeys.includes(keys.pin)) {
        setStatus("enabled");
        setIsCreating(false);
        return;
      }

      const verifier = await createMobilePinVerifier(pin);
      await SecureStoragePlugin.set({
        key: keys.attempts,
        value: JSON.stringify({ failedAttempts: 0, blockedUntil: 0 }),
      });
      await SecureStoragePlugin.set({ key: keys.pin, value: verifier });
      window.dispatchEvent(
        new CustomEvent(MOBILE_PIN_ENABLED_EVENT, {
          detail: { profileId },
        }),
      );
      setStatus("enabled");
      setIsCreating(false);
      setPin("");
      setConfirmationPin("");
    } catch (error) {
      console.error("Unable to create the mobile security PIN.", error);
      setMessage("The PIN could not be saved securely. Update the app or try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-950">Security PIN</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          Sign in first, then set a six-digit PIN to unlock this app at startup and after 15 minutes away.
        </p>
      </div>

      {status === "checking" && (
        <p className="text-sm text-slate-600" role="status">
          Checking this device...
        </p>
      )}
      {status === "enabled" && (
        <p className="text-sm font-medium text-emerald-800" role="status">
          A security PIN is enabled on this device.
        </p>
      )}
      {status === "disabled" && !isCreating && (
        <button
          className="min-h-11 rounded-xl bg-[var(--brand-blue)] px-4 py-2.5 text-sm font-semibold text-white"
          onClick={() => setIsCreating(true)}
          type="button"
        >
          Create security PIN
        </button>
      )}
      {status === "unavailable" && (
        <p className="text-sm text-amber-800" role="status">
          Secure PIN storage is not available in this app version. Install the latest Quozira APK to enable it.
        </p>
      )}
      {status === "error" && (
        <p className="text-sm text-red-700" role="alert">
          Secure PIN storage could not be opened. Update the app and try again.
        </p>
      )}

      {isCreating && status === "disabled" && (
        <form className="space-y-4" onSubmit={handleCreatePin}>
          <div className="space-y-2">
            <label className="block text-sm font-medium" htmlFor="profile-security-pin">
              Six-digit PIN
            </label>
            <input
              autoComplete="new-password"
              className="min-h-12 w-full rounded-xl border border-slate-300 px-4 text-center text-xl tracking-[0.5em] outline-none focus:border-[var(--brand-blue)] focus:ring-2 focus:ring-blue-100"
              id="profile-security-pin"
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
            <label className="block text-sm font-medium" htmlFor="profile-security-pin-confirm">
              Confirm PIN
            </label>
            <input
              autoComplete="new-password"
              className="min-h-12 w-full rounded-xl border border-slate-300 px-4 text-center text-xl tracking-[0.5em] outline-none focus:border-[var(--brand-blue)] focus:ring-2 focus:ring-blue-100"
              id="profile-security-pin-confirm"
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
          <div className="flex flex-wrap gap-3">
            <button
              className="min-h-11 rounded-xl bg-[var(--brand-blue)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
              disabled={
                isSaving ||
                !isValidMobilePin(pin) ||
                !isValidMobilePin(confirmationPin)
              }
              type="submit"
            >
              {isSaving ? "Saving PIN..." : "Save security PIN"}
            </button>
            <button
              className="min-h-11 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700"
              disabled={isSaving}
              onClick={() => {
                setIsCreating(false);
                setMessage("");
              }}
              type="button"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </Card>
  );
}

function subscribeToNothing() {
  return () => {};
}

function getNativePlatform() {
  return Capacitor.isNativePlatform();
}

function getServerSnapshot() {
  return false;
}
