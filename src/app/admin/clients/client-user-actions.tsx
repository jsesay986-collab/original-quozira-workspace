"use client";

import { useActionState, type FormEvent } from "react";
import {
  cancelClientInvitation,
  resendClientUserInvitation,
  suspendClientUser,
  type ClientUserActionState,
} from "./actions";
import type { ProfileStatus } from "@/lib/supabase/database.types";
import { FormFeedback } from "@/components/form-feedback";

const initialState: ClientUserActionState = {};

export function ClientUserActions({
  clientId,
  userId,
  status,
}: {
  clientId: string;
  userId: string;
  status: ProfileStatus;
}) {
  const [resendState, resendAction, resendPending] = useActionState(
    resendClientUserInvitation,
    initialState
  );
  const [cancelState, cancelAction, cancelPending] = useActionState(
    cancelClientInvitation,
    initialState
  );
  const [suspendState, suspendAction, suspendPending] = useActionState(
    suspendClientUser,
    initialState
  );

  return (
    <div className="flex flex-col gap-3 sm:items-end">
      {status === "invited" && (
        <>
          <form action={resendAction} aria-busy={resendPending}>
            <input name="clientId" type="hidden" value={clientId} />
            <input name="userId" type="hidden" value={userId} />
            <button
              className="inline-flex min-h-11 items-center rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:opacity-60"
              disabled={resendPending}
              type="submit"
            >
              <span aria-live="polite">
                {resendPending ? "Sending..." : "Resend link"}
              </span>
            </button>
          </form>
          <form
            action={cancelAction}
            aria-busy={cancelPending}
            onSubmit={(event) =>
              confirmAction(event, "Cancel this invitation?")
            }
          >
            <input name="clientId" type="hidden" value={clientId} />
            <input name="userId" type="hidden" value={userId} />
            <button
              className="inline-flex min-h-11 items-center rounded-lg border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800 disabled:opacity-60"
              disabled={cancelPending}
              type="submit"
            >
              <span aria-live="polite">
                {cancelPending ? "Cancelling..." : "Cancel invitation"}
              </span>
            </button>
          </form>
        </>
      )}
      {status === "active" && (
        <form
          action={suspendAction}
          aria-busy={suspendPending}
          onSubmit={(event) =>
            confirmAction(
              event,
              "Suspend this client account? It will immediately lose Workspace access."
            )
          }
        >
          <input name="clientId" type="hidden" value={clientId} />
          <input name="userId" type="hidden" value={userId} />
          <button
            className="inline-flex min-h-11 items-center rounded-lg border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800 disabled:opacity-60"
            disabled={suspendPending}
            type="submit"
          >
            <span aria-live="polite">
              {suspendPending ? "Suspending..." : "Suspend account"}
            </span>
          </button>
        </form>
      )}

      {[resendState, cancelState, suspendState].map((state, index) => (
        <FormFeedback
          key={`${index}-${state.message ?? "empty"}`}
          message={state.message}
          success={state.success}
        />
      ))}
    </div>
  );
}

function confirmAction(event: FormEvent<HTMLFormElement>, message: string) {
  if (!window.confirm(message)) {
    event.preventDefault();
  }
}
