"use client";

import { useState } from "react";
import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import {
  cleanupProfilePhotoObjects,
  inviteStaffMember,
  offboardStaffMember,
  resendStaffInvitation,
  setStaffPosition,
  updateStaffContactVisibility,
  type CleanupActionState,
  type OffboardActionState,
  type PositionActionState,
  type StaffActionState,
} from "./actions";

type ClientOption = { id: string; company_name: string };

const initialStaffState: StaffActionState = {};
const initialPositionState: PositionActionState = {};
const initialOffboardState: OffboardActionState = {};
const initialCleanupState: CleanupActionState = {};

export function StaffInviteForm({ clients }: { clients: ClientOption[] }) {
  const [state, action, pending] = useActionState(
    inviteStaffMember,
    initialStaffState
  );
  const [role, setRole] = useState("employee");
  const supportsAssignments = role === "manager" || role === "employee";

  return (
    <form action={action} aria-busy={pending} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" error={state.errors?.fullName}>
          <input
            autoComplete="name"
            className={inputClass}
            maxLength={120}
            name="fullName"
            required
          />
        </Field>
        <Field label="Email address" error={state.errors?.email}>
          <input
            autoComplete="email"
            className={inputClass}
            maxLength={254}
            name="email"
            required
            type="email"
          />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Role" error={state.errors?.role}>
          <select
            className={inputClass}
            name="role"
            onChange={(event) => setRole(event.target.value)}
            value={role}
          >
            <option value="employee">Employee</option>
            <option value="manager">Manager</option>
            <option value="admin">Administrator</option>
            <option value="accountant">Accountant</option>
          </select>
        </Field>
        <Field label="Position / job title (optional)" error={state.errors?.position}>
          <input
            className={inputClass}
            maxLength={120}
            name="position"
            placeholder="For example, Customer Care Specialist"
          />
        </Field>
      </div>

      <fieldset className="space-y-3 rounded-xl border border-slate-200 p-4">
        <legend className="px-1 text-sm font-medium">Client assignments (optional)</legend>
        {!supportsAssignments ? (
          <p className="text-sm text-slate-600">
            Client assignments are available only for managers and employees.
          </p>
        ) : clients.length === 0 ? (
          <p className="text-sm text-slate-600">No client companies are available to assign.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {clients.map((client) => (
              <label className="flex min-h-10 items-center gap-2 text-sm" key={client.id}>
                <input
                  className="size-4 accent-[var(--brand-blue)]"
                  name="clientIds"
                  type="checkbox"
                  value={client.id}
                />
                <span>{client.company_name}</span>
              </label>
            ))}
          </div>
        )}
        {state.errors?.clientIds && (
          <p className="text-sm text-red-700">{state.errors.clientIds}</p>
        )}
      </fieldset>

      <p className="text-sm leading-6 text-slate-600">
        Only a Super Administrator with MFA verification can send staff invitations. The selected role is applied through the protected staff-role function; position is a display label only.
      </p>
      <FormFeedback message={state.message} success={state.success} />
      <button className={primaryButtonClass} disabled={pending} type="submit">
        {pending ? "Preparing invitation..." : "Invite staff member"}
      </button>
    </form>
  );
}

export function SetStaffPositionForm({
  profileId,
  position,
}: {
  profileId: string;
  position: string | null;
}) {
  const [state, action, pending] = useActionState(
    setStaffPosition,
    initialPositionState
  );

  return (
    <form action={action} aria-busy={pending} className="space-y-3">
      <input name="profileId" type="hidden" value={profileId} />
      <Field label="Position / job title">
        <input
          className={inputClass}
          defaultValue={position ?? ""}
          maxLength={120}
          name="position"
          placeholder="For example, CEO & Founder"
        />
      </Field>
      <p className="text-xs leading-5 text-slate-600">
        Only a different AAL2 administrator may set this label. It does not grant system access.
      </p>
      <FormFeedback message={state.message} success={state.success} />
      <button className={primaryButtonClass} disabled={pending} type="submit">
        {pending ? "Saving..." : "Save position"}
      </button>
    </form>
  );
}

export function StaffContactVisibilityForm({
  profileId,
  emailVisible,
  phoneVisible,
}: {
  profileId: string;
  emailVisible: boolean;
  phoneVisible: boolean;
}) {
  const [state, action, pending] = useActionState(
    updateStaffContactVisibility,
    initialPositionState
  );

  return (
    <form action={action} aria-busy={pending} className="space-y-4">
      <input name="profileId" type="hidden" value={profileId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Show email to assigned clients">
          <select className={inputClass} defaultValue={emailVisible ? "on" : "off"} name="showEmail">
            <option value="off">No</option>
            <option value="on">Yes</option>
          </select>
        </Field>
        <Field label="Show phone to assigned clients">
          <select className={inputClass} defaultValue={phoneVisible ? "on" : "off"} name="showPhone">
            <option value="off">No</option>
            <option value="on">Yes</option>
          </select>
        </Field>
      </div>
      <p className="text-xs leading-5 text-slate-600">
        By default, clients see assigned staff names, photos and positions only. These options require administrator approval.
      </p>
      <FormFeedback message={state.message} success={state.success} />
      <button className={secondaryButtonClass} disabled={pending} type="submit">
        {pending ? "Saving..." : "Save contact visibility"}
      </button>
    </form>
  );
}

export function ResendStaffInvitationForm({ profileId }: { profileId: string }) {
  const [state, action, pending] = useActionState(
    resendStaffInvitation,
    initialStaffState
  );

  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input name="profileId" type="hidden" value={profileId} />
      <button className={secondaryButtonClass} disabled={pending} type="submit">
        {pending ? "Sending..." : "Resend invitation"}
      </button>
      <FormFeedback message={state.message} success={state.success} />
    </form>
  );
}

export function OffboardStaffForm({
  profileId,
  affectedClientCount,
}: {
  profileId: string;
  affectedClientCount: number;
}) {
  const [state, action, pending] = useActionState(
    offboardStaffMember,
    initialOffboardState
  );

  return (
    <form action={action} className="space-y-4" aria-busy={pending}>
      <input name="profileId" type="hidden" value={profileId} />
      <p className="text-sm leading-6 text-slate-700">
        This will suspend the account, ban Auth access and revoke {affectedClientCount}{" "}
        affected client assignment{affectedClientCount === 1 ? "" : "s"}.
      </p>
      <Field label="Offboarding reason">
        <textarea
          className={`${inputClass} min-h-24`}
          maxLength={500}
          minLength={10}
          name="reason"
          required
        />
      </Field>
      <Field label={"Type \"OFFBOARD\" to confirm"}>
        <input
          autoComplete="off"
          className={inputClass}
          maxLength={20}
          name="confirmation"
          required
        />
      </Field>
      <p className="text-xs leading-5 text-slate-600">
        The owner must separately remove this person&apos;s access to client mailboxes.
      </p>
      <FormFeedback message={state.message} success={state.success} />
      <button
        className="min-h-11 rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-800 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Offboarding..." : "Suspend and offboard staff"}
      </button>
    </form>
  );
}

export function ProfilePhotoCleanupForm({ pendingCount }: { pendingCount: number }) {
  const [state, action, pending] = useActionState(
    cleanupProfilePhotoObjects,
    initialCleanupState
  );

  return (
    <form action={action} className="space-y-3">
      <p className="text-sm text-slate-600">
        {pendingCount} replaced or failed-upload photo(s) are waiting for private Storage cleanup.
      </p>
      <button className={secondaryButtonClass} disabled={pending || pendingCount === 0} type="submit">
        {pending ? "Cleaning..." : "Retry photo cleanup"}
      </button>
      <FormFeedback message={state.message} success={state.success} />
    </form>
  );
}

function Field({
  children,
  error,
  label,
}: {
  children: React.ReactNode;
  error?: string;
  label: string;
}) {
  return (
    <label className="block space-y-2 text-sm font-medium">
      <span>{label}</span>
      {children}
      {error && <span className="block font-normal text-red-700">{error}</span>}
    </label>
  );
}

const inputClass =
  "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]";
const primaryButtonClass =
  "min-h-11 rounded-lg bg-[var(--brand-blue)] px-4 py-2.5 text-sm font-medium text-white hover:bg-[var(--brand-blue-hover)] disabled:cursor-not-allowed disabled:opacity-60";
const secondaryButtonClass =
  "min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60";
