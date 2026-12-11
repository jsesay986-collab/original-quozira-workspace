"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  allowedWorkRequestStatuses,
  workRequestStatusLabels,
} from "@/lib/admin/work-requests";
import type { WorkRequestStatus } from "@/lib/supabase/database.types";
import { FormFeedback } from "@/components/form-feedback";
import {
  convertWorkRequestToProject,
  updateWorkRequestStatus,
  type WorkRequestReviewActionState,
} from "./actions";

type WorkRequest = {
  id: string;
  status: WorkRequestStatus;
  convertedProjectId: string | null;
};

const initialState: WorkRequestReviewActionState = {};

export function WorkRequestReviewForm({
  request,
}: {
  request: WorkRequest;
}) {
  const [statusState, statusAction, statusPending] = useActionState(
    updateWorkRequestStatus,
    initialState
  );
  const [convertState, convertAction, convertPending] = useActionState(
    convertWorkRequestToProject,
    initialState
  );
  const options = allowedWorkRequestStatuses(request.status);

  return (
    <div className="space-y-4 border-t border-zinc-100 pt-4">
      {options.length > 0 && (
        <form
          action={statusAction}
          aria-busy={statusPending}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <input name="requestId" type="hidden" value={request.id} />
          <div className="min-w-52 flex-1 space-y-2">
            <label
              className="block text-sm font-medium"
              htmlFor={`request-status-${request.id}`}
            >
              Review status
            </label>
            <select
              className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
              defaultValue={request.status}
              id={`request-status-${request.id}`}
              name="status"
              required
            >
              {options.map((status) => (
                <option key={status} value={status}>
                  {workRequestStatusLabels[status]}
                </option>
              ))}
            </select>
          </div>
          <button
            className="min-h-11 rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={statusPending}
            type="submit"
          >
            {statusPending ? "Saving..." : "Save status"}
          </button>
        </form>
      )}
      <FormFeedback message={statusState.message} success={statusState.success} />
      {request.status === "accepted" && (
        <form action={convertAction} aria-busy={convertPending}>
          <input name="requestId" type="hidden" value={request.id} />
          <button
            className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={convertPending}
            type="submit"
          >
            {convertPending ? "Converting..." : "Convert to project"}
          </button>
        </form>
      )}
      <FormFeedback message={convertState.message} success={convertState.success} />
      {request.status === "converted" && request.convertedProjectId && (
        <Link
          className="inline-flex min-h-11 items-center rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          href={`/admin/projects/${request.convertedProjectId}`}
        >
          Open converted project
        </Link>
      )}
    </div>
  );
}
