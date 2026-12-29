"use client";

import { useActionState } from "react";
import {
  issueProjectSpaceCode,
  revokeProjectSpaceCode,
  saveProjectSpace,
  updateProjectSpaceStage,
  updateProjectSpaceThread,
  type ProjectSpaceActionState,
} from "./actions";

const initialState: ProjectSpaceActionState = {};
const inputClassName =
  "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]";
const buttonClassName =
  "inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--brand-navy)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--brand-navy-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]";

function ActionMessage({ state }: { state: ProjectSpaceActionState }) {
  if (!state.message) return null;
  return (
    <p
      className={`text-sm ${state.success ? "text-emerald-800" : "text-rose-800"}`}
      role="status"
    >
      {state.message}
    </p>
  );
}

export function ProjectSpaceSettingsForm({
  projectId,
  enabled,
  scopeIncluded,
  scopeExcluded,
  previewPath,
}: {
  projectId: string;
  enabled: boolean;
  scopeIncluded: string;
  scopeExcluded: string;
  previewPath: string | null;
}) {
  const [state, action, pending] = useActionState(saveProjectSpace, initialState);
  return (
    <form action={action} className="space-y-4">
      <input name="projectId" type="hidden" value={projectId} />
      <label className="flex items-start gap-3 text-sm font-medium">
        <input
          className="mt-1 size-4 accent-[var(--brand-navy)]"
          defaultChecked={enabled}
          name="enabled"
          type="checkbox"
        />
        <span>
          Enable the client project space
          <span className="mt-1 block font-normal text-slate-600">
            Disabling revokes issued codes and sessions. Issue a new code if you enable it again.
          </span>
        </span>
      </label>
      <label className="block space-y-1 text-sm font-medium">
        Included in scope
        <textarea
          className={inputClassName}
          defaultValue={scopeIncluded}
          maxLength={12000}
          name="scopeIncluded"
          rows={4}
        />
      </label>
      <label className="block space-y-1 text-sm font-medium">
        Not included in scope
        <textarea
          className={inputClassName}
          defaultValue={scopeExcluded}
          maxLength={12000}
          name="scopeExcluded"
          rows={4}
        />
      </label>
      <label className="block space-y-1 text-sm font-medium">
        Protected preview path
        <input
          className={inputClassName}
          defaultValue={previewPath ?? ""}
          maxLength={500}
          name="previewPath"
          placeholder="/client-projects/example"
          type="text"
        />
        <span className="block text-xs font-normal text-slate-600">
          Enter a path on the configured protected preview origin, not a public URL.
        </span>
      </label>
      <button className={buttonClassName} disabled={pending} type="submit">
        {pending ? "Saving..." : "Save project space"}
      </button>
      <ActionMessage state={state} />
    </form>
  );
}

export function ProjectSpaceCodeForm({ projectId }: { projectId: string }) {
  const [state, action, pending] = useActionState(
    issueProjectSpaceCode,
    initialState
  );
  return (
    <form action={action} className="space-y-4">
      <input name="projectId" type="hidden" value={projectId} />
      <label className="block max-w-xs space-y-1 text-sm font-medium">
        Code validity (days)
        <input
          className={inputClassName}
          defaultValue={30}
          max={90}
          min={1}
          name="expiresDays"
          required
          type="number"
        />
      </label>
      <button className={buttonClassName} disabled={pending} type="submit">
        {pending ? "Generating..." : "Generate / renew access code"}
      </button>
      <ActionMessage state={state} />
      {state.code && (
        <div className="space-y-2 rounded-lg border border-emerald-300 bg-emerald-50 p-4">
          <p className="text-sm font-semibold text-emerald-950">
            Copy this code now. It will not be shown again.
          </p>
          <output className="block break-all rounded bg-white p-3 font-mono text-sm text-slate-900">
            {state.code}
          </output>
          <p className="text-xs text-emerald-900">
            Expires {state.expiresAt ? new Date(state.expiresAt).toLocaleString() : ""}
          </p>
        </div>
      )}
    </form>
  );
}

export function RevokeProjectSpaceCodeForm({
  projectId,
  codeId,
}: {
  projectId: string;
  codeId: string;
}) {
  const [state, action, pending] = useActionState(
    revokeProjectSpaceCode,
    initialState
  );
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input name="projectId" type="hidden" value={projectId} />
      <input name="codeId" type="hidden" value={codeId} />
      <button
        className="min-h-10 rounded-lg border border-rose-300 px-3 py-2 text-sm font-semibold text-rose-800 hover:bg-rose-50"
        disabled={pending}
        type="submit"
      >
        {pending ? "Revoking..." : "Revoke"}
      </button>
      <ActionMessage state={state} />
    </form>
  );
}

export function ProjectSpaceStageForm({
  projectId,
  stage,
}: {
  projectId: string;
  stage: {
    id: string;
    status: string;
    summary: string;
  };
}) {
  const [state, action, pending] = useActionState(
    updateProjectSpaceStage,
    initialState
  );
  const defaultStatus =
    stage.status === "approved" ? "in_progress" : stage.status;
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_2fr_auto]">
      <input name="projectId" type="hidden" value={projectId} />
      <input name="stageId" type="hidden" value={stage.id} />
      <select
        className={inputClassName}
        defaultValue={defaultStatus}
        name="status"
      >
        <option value="not_started">Not started</option>
        <option value="in_progress">In progress</option>
        <option value="awaiting_approval">Ready for client approval</option>
      </select>
      <input
        className={inputClassName}
        defaultValue={stage.summary}
        maxLength={4000}
        name="summary"
        placeholder="Client-facing stage update"
      />
      <button className={buttonClassName} disabled={pending} type="submit">
        Save
      </button>
      <div className="sm:col-span-3">
        <ActionMessage state={state} />
      </div>
    </form>
  );
}

export function ProjectSpaceThreadForm({
  projectId,
  thread,
}: {
  projectId: string;
  thread: {
    id: string;
    status: string;
  };
}) {
  const [state, action, pending] = useActionState(
    updateProjectSpaceThread,
    initialState
  );
  return (
    <form action={action} className="space-y-3 rounded-lg border border-slate-200 p-4">
      <input name="projectId" type="hidden" value={projectId} />
      <input name="threadId" type="hidden" value={thread.id} />
      <label className="block space-y-1 text-sm font-medium">
        Update request status
        <select
          className={inputClassName}
          defaultValue={thread.status}
          name="status"
        >
          <option value="open">Open</option>
          <option value="reviewing">Reviewing</option>
          <option value="accepted">Accepted</option>
          <option value="declined">Declined</option>
          <option value="completed">Completed</option>
          <option value="closed">Closed</option>
        </select>
      </label>
      <label className="block space-y-1 text-sm font-medium">
        Reply
        <textarea
          className={inputClassName}
          maxLength={8000}
          name="body"
          rows={3}
        />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input className="size-4 accent-[var(--brand-navy)]" name="internal" type="checkbox" />
        Internal note (not visible to the client)
      </label>
      <button className={buttonClassName} disabled={pending} type="submit">
        {pending ? "Saving..." : "Save reply / status"}
      </button>
      <ActionMessage state={state} />
    </form>
  );
}
