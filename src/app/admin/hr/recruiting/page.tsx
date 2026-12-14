import { io } from "next/cache";
import { notFound } from "next/navigation";
import {
  createCandidate,
  createJobOpening,
  deleteJobOpening,
  updateCandidateStage,
  updateJobOpeningStatus,
} from "@/app/admin/hr/lifecycle-actions";
import { requireStaffProfile } from "@/lib/auth/guards";
import { isHrLifecycleEnabled } from "@/lib/hr/lifecycle-availability";
import {
  canManageHr,
  candidateStageLabels,
  candidateStageOrder,
  jobOpeningStatusLabels,
} from "@/lib/hr/lifecycle";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { HrCandidateStage } from "@/lib/supabase/database.types";

type RecruitingPageProps = PageProps<"/admin/hr/recruiting">;

const staffRoles = [
  "super_admin",
  "admin",
  "manager",
  "employee",
  "accountant",
] as const;

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:border-zinc-500 focus:outline-none";
const labelClass = "mb-1 block text-xs font-medium text-zinc-600";
const buttonClass =
  "rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50";
const smallButtonClass =
  "rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50";

export default async function RecruitingPage({
  searchParams,
}: RecruitingPageProps) {
  await io();
  const params = await searchParams;
  if (!isHrLifecycleEnabled()) notFound();

  const profile = await requireStaffProfile();
  const manager = canManageHr(profile.role);
  const supabase = await createSupabaseServerClient();

  const [openingsResult, candidatesResult] = await Promise.all([
    supabase
      .from("hr_job_openings")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("hr_candidates")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(300),
  ]);

  if (openingsResult.error) throw openingsResult.error;
  if (candidatesResult.error) throw candidatesResult.error;

  const openings = openingsResult.data;
  const candidates = candidatesResult.data;

  const profileIds = new Set<string>();
  for (const o of openings) {
    if (o.hiring_manager_id) profileIds.add(o.hiring_manager_id);
    profileIds.add(o.created_by);
  }
  for (const c of candidates) {
    if (c.employee_id) profileIds.add(c.employee_id);
    profileIds.add(c.created_by);
  }

  const profilesById = new Map<
    string,
    { id: string; full_name: string | null; email: string }
  >();
  if (profileIds.size > 0) {
    const { data: profiles, error } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("id", [...profileIds]);
    if (error) throw error;
    for (const p of profiles ?? []) profilesById.set(p.id, p);
  }

  let staffOptions: { id: string; full_name: string | null; email: string }[] =
    [];
  if (manager) {
    const { data: staff, error } = await supabase
      .from("profiles")
      .select("id, full_name, email, role, status")
      .in("role", [...staffRoles])
      .eq("status", "active")
      .order("full_name");
    if (error) throw error;
    staffOptions = staff ?? [];
  }

  const openingTitle = new Map(openings.map((o) => [o.id, o.title]));
  const nameOf = (id: string | null) =>
    id ? (profilesById.get(id)?.full_name ?? profilesById.get(id)?.email ?? "—") : "—";

  const activeCandidates = candidates.filter(
    (c) => !["hired", "rejected", "withdrawn"].includes(c.stage)
  );
  const finalCandidates = candidates.filter((c) =>
    ["hired", "rejected", "withdrawn"].includes(c.stage)
  );

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          People
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Recruiting
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
          Track job openings and move candidates through the hiring pipeline.
          Managers and admins manage openings and stages; hired candidates link
          to a staff profile.
        </p>
      </header>

      {params.message && (
        <p
          className={
            params.kind === "error"
              ? "rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
              : "rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
          }
          role={params.kind === "error" ? "alert" : "status"}
        >
          {params.message}
        </p>
      )}

      {!manager && (
        <p className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-600">
          You have read-only access to recruiting data.
        </p>
      )}

      {manager && (
        <section className="grid gap-4 lg:grid-cols-2">
          <form
            action={createJobOpening}
            className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5"
          >
            <h2 className="text-base font-semibold">New job opening</h2>
            <div>
              <label className={labelClass} htmlFor="jo-title">
                Title
              </label>
              <input
                id="jo-title"
                name="title"
                required
                maxLength={200}
                className={inputClass}
                placeholder="e.g. Senior Accountant"
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="jo-department">
                Department
              </label>
              <input
                id="jo-department"
                name="department"
                maxLength={120}
                className={inputClass}
                placeholder="Optional"
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="jo-manager">
                Hiring manager
              </label>
              <select
                id="jo-manager"
                name="hiring_manager_id"
                className={inputClass}
                defaultValue=""
              >
                <option value="">Unassigned</option>
                {staffOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name ?? s.email}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="jo-description">
                Description
              </label>
              <textarea
                id="jo-description"
                name="description"
                rows={3}
                maxLength={8000}
                className={inputClass}
              />
            </div>
            <button type="submit" className={buttonClass}>
              Create opening
            </button>
          </form>

          <form
            action={createCandidate}
            className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5"
          >
            <h2 className="text-base font-semibold">Add candidate</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="c-name">
                  Full name
                </label>
                <input
                  id="c-name"
                  name="full_name"
                  required
                  maxLength={200}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="c-position">
                  Position
                </label>
                <input
                  id="c-position"
                  name="position"
                  required
                  maxLength={200}
                  className={inputClass}
                  placeholder="Role applied for"
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="c-email">
                  Email
                </label>
                <input
                  id="c-email"
                  name="email"
                  type="email"
                  maxLength={320}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="c-phone">
                  Phone
                </label>
                <input
                  id="c-phone"
                  name="phone"
                  maxLength={60}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="c-opening">
                  Job opening
                </label>
                <select
                  id="c-opening"
                  name="job_opening_id"
                  className={inputClass}
                  defaultValue=""
                >
                  <option value="">None</option>
                  {openings.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor="c-source">
                  Source
                </label>
                <input
                  id="c-source"
                  name="source"
                  maxLength={120}
                  className={inputClass}
                  placeholder="Referral, LinkedIn, ..."
                />
              </div>
            </div>
            <button type="submit" className={buttonClass}>
              Add candidate
            </button>
          </form>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Job openings</h2>
        {openings.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600">
            No job openings yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {openings.map((o) => (
              <li
                key={o.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4"
              >
                <div>
                  <p className="font-medium text-zinc-900">{o.title}</p>
                  <p className="text-xs text-zinc-500">
                    {o.department ?? "No department"} · Hiring manager:{" "}
                    {nameOf(o.hiring_manager_id)} ·{" "}
                    {candidates.filter((c) => c.job_opening_id === o.id).length}{" "}
                    candidates
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700">
                    {jobOpeningStatusLabels[o.status]}
                  </span>
                  {manager && (
                    <>
                      {o.status === "draft" && (
                        <form action={updateJobOpeningStatus}>
                          <input type="hidden" name="id" value={o.id} />
                          <input type="hidden" name="status" value="open" />
                          <input type="hidden" name="opened_at" value="" />
                          <input type="hidden" name="closed_at" value="" />
                          <button type="submit" className={smallButtonClass}>
                            Open
                          </button>
                        </form>
                      )}
                      {o.status === "open" && (
                        <form action={updateJobOpeningStatus}>
                          <input type="hidden" name="id" value={o.id} />
                          <input type="hidden" name="status" value="on_hold" />
                          <input type="hidden" name="opened_at" value={o.opened_at ?? ""} />
                          <input type="hidden" name="closed_at" value="" />
                          <button type="submit" className={smallButtonClass}>
                            Hold
                          </button>
                        </form>
                      )}
                      {(o.status === "open" || o.status === "on_hold" || o.status === "draft") && (
                        <form action={updateJobOpeningStatus}>
                          <input type="hidden" name="id" value={o.id} />
                          <input type="hidden" name="status" value="closed" />
                          <input type="hidden" name="opened_at" value={o.opened_at ?? ""} />
                          <input type="hidden" name="closed_at" value="" />
                          <button type="submit" className={smallButtonClass}>
                            Close
                          </button>
                        </form>
                      )}
                      <form action={deleteJobOpening}>
                        <input type="hidden" name="id" value={o.id} />
                        <button
                          type="submit"
                          className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          Delete
                        </button>
                      </form>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Active candidates</h2>
        {activeCandidates.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600">
            No active candidates.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
            <table className="min-w-full divide-y divide-zinc-200 text-sm">
              <thead className="bg-zinc-50 text-left text-xs font-medium uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="px-4 py-3">Candidate</th>
                  <th className="px-4 py-3">Position</th>
                  <th className="px-4 py-3">Opening</th>
                  <th className="px-4 py-3">Stage</th>
                  {manager && <th className="px-4 py-3">Update</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {activeCandidates.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-zinc-900">{c.full_name}</p>
                      <p className="text-xs text-zinc-500">
                        {c.email ?? "—"} {c.phone ? `· ${c.phone}` : ""}
                        {c.source ? ` · ${c.source}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-zinc-700">{c.position}</td>
                    <td className="px-4 py-3 text-zinc-700">
                      {c.job_opening_id
                        ? (openingTitle.get(c.job_opening_id) ?? "—")
                        : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
                        {candidateStageLabels[c.stage]}
                      </span>
                    </td>
                    {manager && (
                      <td className="px-4 py-3">
                        <form
                          action={updateCandidateStage}
                          className="flex flex-wrap items-center gap-2"
                        >
                          <input type="hidden" name="id" value={c.id} />
                          <select
                            name="stage"
                            defaultValue={c.stage}
                            className="rounded-md border border-zinc-300 px-2 py-1 text-xs"
                          >
                            {[...candidateStageOrder, "rejected", "withdrawn"].map(
                              (s) => (
                                <option key={s} value={s}>
                                  {candidateStageLabels[s as HrCandidateStage]}
                                </option>
                              )
                            )}
                          </select>
                          <input
                            name="stage_note"
                            placeholder="Note (required for reject/withdraw/hire)"
                            maxLength={2000}
                            className="w-44 rounded-md border border-zinc-300 px-2 py-1 text-xs"
                          />
                          <select
                            name="employee_id"
                            defaultValue=""
                            className="rounded-md border border-zinc-300 px-2 py-1 text-xs"
                            title="Employee profile (required when marking hired)"
                          >
                            <option value="">No employee link</option>
                            {staffOptions.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.full_name ?? s.email}
                              </option>
                            ))}
                          </select>
                          <button type="submit" className={smallButtonClass}>
                            Save
                          </button>
                        </form>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-zinc-500">
          Rejecting or withdrawing requires a stage note; marking hired requires
          both a note and an employee profile link. Final stages cannot be
          changed afterwards.
        </p>
      </section>

      {finalCandidates.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Closed candidates</h2>
          <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
            <table className="min-w-full divide-y divide-zinc-200 text-sm">
              <thead className="bg-zinc-50 text-left text-xs font-medium uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="px-4 py-3">Candidate</th>
                  <th className="px-4 py-3">Position</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {finalCandidates.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-medium text-zinc-900">
                      {c.full_name}
                    </td>
                    <td className="px-4 py-3 text-zinc-700">{c.position}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700">
                        {candidateStageLabels[c.stage as HrCandidateStage]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-zinc-700">
                      {nameOf(c.employee_id)}
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-500">
                      {c.stage_note ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
