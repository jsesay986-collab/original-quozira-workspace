"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ProfileAvatar } from "@/components/profile-avatar";

type UploadResponse = {
  message?: string;
};

export function ProfilePhotoUpload({
  profileId,
  fullName,
  avatarPath,
}: {
  profileId: string;
  fullName: string | null;
  avatarPath: string | null;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{
    message: string;
    success: boolean;
  } | null>(null);

  async function submitPhoto(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    const form = event.currentTarget;
    const photo = new FormData(form).get("photo");
    if (!(photo instanceof File) || photo.size === 0) {
      setFeedback({ message: "Choose a photo first.", success: false });
      return;
    }

    if (photo.size > 2 * 1024 * 1024) {
      setFeedback({
        message: "Choose a JPEG, PNG or WebP photo no larger than 2 MB.",
        success: false,
      });
      return;
    }

    setPending(true);
    try {
      let response: Response;
      try {
        response = await fetch("/api/profile/photo", {
          method: "POST",
          body: new FormData(form),
        });
      } catch {
        setFeedback({
          message: "The upload response was interrupted. Reload the page and check your profile before retrying.",
          success: false,
        });
        return;
      }

      let result: UploadResponse;
      try {
        result = (await response.json()) as UploadResponse;
      } catch {
        setFeedback({
          message: `The photo service returned an unreadable response (HTTP ${response.status}). Reload the page and check your profile before retrying.`,
          success: false,
        });
        return;
      }

      setFeedback({
        message: result.message ?? "The photo upload could not be confirmed.",
        success: response.ok,
      });
      if (response.ok) {
        form.reset();
        router.refresh();
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <ProfileAvatar
        avatarPath={avatarPath}
        name={fullName}
        profileId={profileId}
        size={72}
      />
      <form className="min-w-0 flex-1 space-y-3" onSubmit={submitPhoto}>
        <div className="space-y-1">
          <label className="block text-sm font-medium" htmlFor="profile-photo">
            Profile photo
          </label>
          <p className="text-xs leading-5 text-slate-600">
            JPEG, PNG or WebP, up to 2 MB. Photos are privately resized and re-encoded.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input
            accept="image/jpeg,image/png,image/webp"
            className="block min-h-11 max-w-full text-sm text-slate-700 file:mr-3 file:min-h-10 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:text-sm file:font-medium file:text-slate-800"
            id="profile-photo"
            name="photo"
            required
            type="file"
          />
          <button
            className="min-h-11 rounded-lg bg-[var(--brand-blue)] px-4 text-sm font-medium text-white hover:bg-[var(--brand-blue-hover)] disabled:cursor-not-allowed disabled:opacity-60"
            disabled={pending}
            type="submit"
          >
            {pending ? "Uploading..." : "Upload photo"}
          </button>
        </div>
        {feedback && (
          <p
            className={
              feedback.success ? "text-sm text-emerald-800" : "text-sm text-red-700"
            }
            role={feedback.success ? "status" : "alert"}
          >
            {feedback.message}
          </p>
        )}
      </form>
    </div>
  );
}
