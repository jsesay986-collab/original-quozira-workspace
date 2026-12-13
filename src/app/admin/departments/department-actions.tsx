"use client";

import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import {
  createStarterDepartments,
  type DepartmentActionState,
} from "./actions";

const initialState: DepartmentActionState = {};

export function StarterDepartmentsButton() {
  const [state, action, pending] = useActionState(
    createStarterDepartments,
    initialState
  );

  return (
    <form action={action}>
      <button
        className="min-h-11 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Creating..." : "Create starter departments"}
      </button>
      <FormFeedback message={state.message} success={state.success} />
    </form>
  );
}
