"use client";

import { useEffect, useState, useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import {
  endAttendance,
  startAttendance,
  startWorkTimer,
  stopWorkTimer,
  type WorkTrackingActionState,
} from "./work-tracking/actions";

const initialState: WorkTrackingActionState = {};

type AttendanceSession = { id: string; clockedInAt: string };
type WorkTimer = {
  id: string;
  startedAt: string;
  serviceLabel: string;
  projectName: string | null;
  taskTitle: string | null;
  description: string;
};

export function WorkTrackingControls({
  attendance,
  timer,
  canTrackBillable,
  subscriptions,
  projects,
  tasks,
}: {
  attendance: AttendanceSession | null;
  timer: WorkTimer | null;
  canTrackBillable: boolean;
  subscriptions: { id: string; label: string }[];
  projects: { id: string; label: string }[];
  tasks: { id: string; label: string }[];
}) {
  const [startAttendanceState, startAttendanceAction, startingAttendance] =
    useActionState(startAttendance, initialState);
  const [endAttendanceState, endAttendanceAction, endingAttendance] =
    useActionState(endAttendance, initialState);
  const [startTimerState, startTimerAction, startingTimer] = useActionState(
    startWorkTimer,
    initialState
  );
  const [stopTimerState, stopTimerAction, stoppingTimer] = useActionState(
    stopWorkTimer,
    initialState
  );

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-semibold">Attendance</h2>
          <p className="mt-1 text-sm leading-6 text-zinc-600">
            Online/offline records your attendance only; it does not count as
            billable service time.
          </p>
        </div>
        {attendance ? (
          <div className="space-y-3">
            <p className="text-sm text-emerald-800">
              Online since {new Date(attendance.clockedInAt).toLocaleString()}
            </p>
            <form action={endAttendanceAction}>
              <input name="sessionId" type="hidden" value={attendance.id} />
              <button
                className="min-h-11 rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium disabled:opacity-60"
                disabled={endingAttendance}
                type="submit"
              >
                {endingAttendance ? "Going offline..." : "Go offline"}
              </button>
              <FormFeedback
                message={endAttendanceState.message}
                success={endAttendanceState.success}
              />
            </form>
          </div>
        ) : (
          <form action={startAttendanceAction}>
            <button
              className="min-h-11 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
              disabled={startingAttendance}
              type="submit"
            >
              {startingAttendance ? "Going online..." : "Go online"}
            </button>
            <FormFeedback
              message={startAttendanceState.message}
              success={startAttendanceState.success}
            />
          </form>
        )}
      </section>

      <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-semibold">Billable work timer</h2>
          <p className="mt-1 text-sm leading-6 text-zinc-600">
            Start this separately for a paid client service. Stopping it records
            billable hours and updates the client’s remaining balance.
          </p>
        </div>
        {timer ? (
          <div className="space-y-3">
            <div className="rounded-xl bg-amber-50 p-4">
              <p className="font-medium">{timer.serviceLabel}</p>
              {timer.projectName && (
                <p className="mt-1 text-sm text-zinc-700">
                  Project: {timer.projectName}
                </p>
              )}
              {timer.taskTitle && (
                <p className="mt-1 text-sm text-zinc-700">
                  Task: {timer.taskTitle}
                </p>
              )}
              {timer.description && (
                <p className="mt-1 text-sm text-zinc-700">{timer.description}</p>
              )}
              <TimerElapsed startedAt={timer.startedAt} />
            </div>
            <form action={stopTimerAction}>
              <input name="timerId" type="hidden" value={timer.id} />
              <button
                className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                disabled={stoppingTimer}
                type="submit"
              >
                {stoppingTimer ? "Saving time..." : "Stop and record time"}
              </button>
              <FormFeedback
                message={stopTimerState.message}
                success={stopTimerState.success}
              />
            </form>
          </div>
        ) : !canTrackBillable ? (
          <p className="text-sm leading-6 text-zinc-600">
            Billable timers are available to managers and employees assigned to
            an active client service.
          </p>
        ) : !attendance ? (
          <p className="text-sm leading-6 text-amber-800">
            Go online before starting billable work.
          </p>
        ) : subscriptions.length === 0 ? (
          <p className="text-sm leading-6 text-zinc-600">
            No paid, active client service is currently available for your
            assignments.
          </p>
        ) : (
          <form action={startTimerAction} className="space-y-3">
            <SelectField
              id="timer-subscription"
              label="Client service"
              name="subscriptionId"
              options={subscriptions}
            />
            <SelectField
              id="timer-project"
              label="Project (optional)"
              name="projectId"
              options={projects}
              optional
            />
            <SelectField
              id="timer-task"
              label="Assigned task (optional)"
              name="taskId"
              options={tasks}
              optional
            />
            <label className="block space-y-1 text-sm">
              <span>Work description (optional)</span>
              <input
                className="min-h-11 w-full rounded-lg border border-zinc-300 px-3"
                maxLength={2000}
                name="description"
              />
            </label>
            <FormFeedback
              message={startTimerState.message}
              success={startTimerState.success}
            />
            <button
              className="min-h-11 rounded-lg bg-amber-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
              disabled={startingTimer}
              type="submit"
            >
              {startingTimer ? "Starting timer..." : "Start billable work"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}

function SelectField({
  id,
  label,
  name,
  options,
  optional = false,
}: {
  id: string;
  label: string;
  name: "subscriptionId" | "projectId" | "taskId";
  options: { id: string; label: string }[];
  optional?: boolean;
}) {
  return (
    <label className="block space-y-1 text-sm">
      <span>{label}</span>
      <select
        className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3"
        defaultValue=""
        id={id}
        name={name}
        required={!optional}
      >
        <option value="">{optional ? "No selection" : "Choose a service"}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function TimerElapsed({ startedAt }: { startedAt: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  const elapsedSeconds = Math.max(
    0,
    Math.floor((now - new Date(startedAt).getTime()) / 1000)
  );
  const hours = Math.floor(elapsedSeconds / 3600);
  const minutes = Math.floor((elapsedSeconds % 3600) / 60);
  const seconds = elapsedSeconds % 60;

  return (
    <p
      aria-live="polite"
      className="mt-3 font-mono text-2xl font-semibold tabular-nums"
    >
      {String(hours).padStart(2, "0")}:{String(minutes).padStart(2, "0")}:
      {String(seconds).padStart(2, "0")}
    </p>
  );
}
