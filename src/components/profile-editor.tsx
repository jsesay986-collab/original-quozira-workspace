"use client";

import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import { ProfilePhotoUpload } from "@/components/profile-photo-upload";
import {
  requestSignInEmailChange,
  updateMyProfile,
  type ProfileActionState,
  type SignInEmailChangeState,
} from "@/app/profile/actions";
import type { AppRole } from "@/lib/supabase/database.types";

const initialState: ProfileActionState = {};
const initialEmailState: SignInEmailChangeState = {};

export type EditableProfile = {
  profileId: string;
  email: string;
  fullName: string;
  position: string;
  avatarPath: string | null;
  bio: string;
  phone: string;
  timezone: string;
  role: AppRole;
};

export function ProfileEditor({ profile }: { profile: EditableProfile }) {
  const [state, action, pending] = useActionState(updateMyProfile, initialState);
  const [emailState, emailAction, emailPending] = useActionState(
    requestSignInEmailChange,
    initialEmailState
  );

  return (
    <div className="space-y-6">
      <ProfilePhotoUpload
        avatarPath={profile.avatarPath}
        fullName={profile.fullName}
        profileId={profile.profileId}
      />

      <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
        <ReadOnlyDetail label="Role" value={formatRole(profile.role)} />
        <ReadOnlyDetail
          label="Position"
          value={profile.position || "Not set"}
        />
        <p className="self-end text-xs leading-5 text-slate-600">
          Administrators manage your position and role. Your role controls access; position is only a display label.
        </p>
      </div>

      <section className="space-y-4 rounded-xl border border-slate-200 p-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Current sign-in email
          </p>
          <p className="mt-1 break-all text-sm font-medium text-slate-900">
            {profile.email}
          </p>
        </div>
        <form
          action={emailAction}
          aria-busy={emailPending}
          className="space-y-3"
        >
          <div className="space-y-2">
            <label
              className="block text-sm font-medium"
              htmlFor="profile-new-sign-in-email"
            >
              New sign-in email
            </label>
            <input
              aria-describedby={
                emailState.errors?.email
                  ? "profile-new-sign-in-email-error"
                  : "profile-new-sign-in-email-help"
              }
              aria-invalid={Boolean(emailState.errors?.email)}
              autoComplete="email"
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
              id="profile-new-sign-in-email"
              maxLength={254}
              name="email"
              required
              type="email"
            />
            <p
              className="text-xs text-slate-500"
              id="profile-new-sign-in-email-help"
            >
              Supabase may require confirmation from your current and new inboxes. Your role and account stay the same.
            </p>
            {emailState.errors?.email && (
              <p
                className="text-sm text-red-700"
                id="profile-new-sign-in-email-error"
              >
                {emailState.errors.email}
              </p>
            )}
          </div>
          <FormFeedback
            message={emailState.message}
            success={emailState.success}
          />
          <button
            className="min-h-11 rounded-lg border border-[var(--brand-blue)] px-4 py-2.5 text-sm font-medium text-[var(--brand-blue)] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={emailPending}
            type="submit"
          >
            {emailPending ? "Sending confirmation..." : "Change sign-in email"}
          </button>
        </form>
      </section>

      <form action={action} aria-busy={pending} className="space-y-4">
        <div className="space-y-2">
          <label className="block text-sm font-medium" htmlFor="profile-full-name">
            Full name
          </label>
          <input
            aria-describedby={state.errors?.fullName ? "profile-full-name-error" : undefined}
            aria-invalid={Boolean(state.errors?.fullName)}
            autoComplete="name"
            className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
            defaultValue={profile.fullName}
            id="profile-full-name"
            maxLength={120}
            name="fullName"
            required
          />
          {state.errors?.fullName && (
            <p className="text-sm text-red-700" id="profile-full-name-error">
              {state.errors.fullName}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium" htmlFor="profile-bio">
            Short bio
          </label>
          <textarea
            aria-describedby={state.errors?.bio ? "profile-bio-error" : "profile-bio-help"}
            aria-invalid={Boolean(state.errors?.bio)}
            className="min-h-28 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
            defaultValue={profile.bio}
            id="profile-bio"
            maxLength={500}
            name="bio"
            rows={4}
          />
          <p className="text-xs text-slate-500" id="profile-bio-help">
            Up to 500 characters.
          </p>
          {state.errors?.bio && (
            <p className="text-sm text-red-700" id="profile-bio-error">
              {state.errors.bio}
            </p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="block text-sm font-medium" htmlFor="profile-phone">
              Phone
            </label>
            <input
              aria-describedby={state.errors?.phone ? "profile-phone-error" : undefined}
              aria-invalid={Boolean(state.errors?.phone)}
              autoComplete="tel"
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
              defaultValue={profile.phone}
              id="profile-phone"
              maxLength={50}
              name="phone"
              type="tel"
            />
            {state.errors?.phone && (
              <p className="text-sm text-red-700" id="profile-phone-error">
                {state.errors.phone}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-medium" htmlFor="profile-timezone">
              Time zone
            </label>
            <input
              aria-describedby={
                state.errors?.timezone ? "profile-timezone-error" : "profile-timezone-help"
              }
              aria-invalid={Boolean(state.errors?.timezone)}
              autoComplete="off"
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
              defaultValue={profile.timezone}
              id="profile-timezone"
              maxLength={100}
              name="timezone"
              required
            />
            <p className="text-xs text-slate-500" id="profile-timezone-help">
              Use an IANA name, such as Africa/Accra or Europe/London.
            </p>
            {state.errors?.timezone && (
              <p className="text-sm text-red-700" id="profile-timezone-error">
                {state.errors.timezone}
              </p>
            )}
          </div>
        </div>

        <FormFeedback message={state.message} success={state.success} />
        <button
          className="min-h-11 rounded-lg bg-[var(--brand-blue)] px-4 py-2.5 text-sm font-medium text-white hover:bg-[var(--brand-blue-hover)] disabled:cursor-not-allowed disabled:opacity-60"
          disabled={pending}
          type="submit"
        >
          {pending ? "Saving profile..." : "Save profile details"}
        </button>
      </form>
    </div>
  );
}

function ReadOnlyDetail({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 break-words text-sm font-medium text-slate-900">{value}</p>
    </div>
  );
}

function formatRole(role: AppRole) {
  return role.replaceAll("_", " ");
}
