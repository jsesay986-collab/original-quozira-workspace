import { io } from "next/cache";
import { notFound } from "next/navigation";
import {
  acknowledgeReview,
  createReview,
  submitReview,
  updateReviewDraft,
} from "@/app/admin/hr/lifecycle-actions";
import { requireStaffProfile } from "@/lib/auth/guards";
import { isHrLifecycleEnabled } from "@/lib/hr/lifecycle-availability";
import {
  canManageHr,
  reviewStatusLabels,
} from "@/lib/hr/lifecycle";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type ReviewsPageProps = PageProps<"/admin/hr/reviews">;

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

function ratingLabel(rating: number | null): string {
  if (rating === null) return "—";
  return `${rating}/5`;
}

export default async function ReviewsPage({
  searchParams,
}: ReviewsPageProps) {
  await io();
  const params = await searchParams;
  if (!isHrLifecycleEnabled()) notFound();

  const profile = await requireStaffProfile();
  const manager = canManageHr(profile.role);
  const supabase = await createSupabaseServerClient();

  const reviewsResult = await supabase
    .from("hr_performance_reviews")
    .select("*")
    .order("review_period", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(300);

  if (reviewsResult.error) throw reviewsResult.error;
  const reviews = reviewsResult.data;

  const profileIds = new Set<string>();
  for (const r of reviews) {
    profileIds.add(r.employee_id);
    profileIds.add(r.reviewer_id);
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
    staffOptions = staff.filter((s) => s.id !== profile.id) ?? [];
  }

  const nameOf = (id: string) =>
    profilesById.get(id)?.full_name ?? profilesById.get(id)?.email ?? id;

  const visibleReviews = reviews.filter(
    (r) => manager || r.employee_id === profile.id || r.reviewer_id === profile.id
  );

  const draftsICanEdit = visibleReviews.filter(
    (r) =>
      r.status === "draft" &&
      (r.reviewer_id === profile.id || manager)
  );
  const pendingMyAck = visibleReviews.filter(
    (r) => r.status === "submitted" && r.employee_id === profile.id
  );

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          People
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Performance reviews
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
          Review cycles for staff. Reviewers draft and submit reviews; the
          employee acknowledges submitted reviews. Nobody can review themselves.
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

      {pendingMyAck.length > 0 && (
        <section className="space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-5">
          <h2 className="text-base font-semibold text-blue-900">
            Reviews awaiting your acknowledgement
          </h2>
          <ul className="space-y-3">
            {pendingMyAck.map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-white p-4"
              >
                <div>
                  <p className="text-sm font-medium text-zinc-900">
                    {r.review_period} · Rating {ratingLabel(r.rating)} · by{" "}
                    {nameOf(r.reviewer_id)}
                  </p>
                  {r.strengths && (
                    <p className="mt-1 text-xs text-zinc-600">
                      Strengths: {r.strengths}
                    </p>
                  )}
                  {r.improvements && (
                    <p className="mt-1 text-xs text-zinc-600">
                      Improvements: {r.improvements}
                    </p>
                  )}
                </div>
                <form action={acknowledgeReview}>
                  <input type="hidden" name="id" value={r.id} />
                  <button type="submit" className={buttonClass}>
                    Acknowledge
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      {manager && (
        <form
          action={createReview}
          className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5"
        >
          <h2 className="text-base font-semibold">New review</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className={labelClass} htmlFor="rv-employee">
                Employee
              </label>
              <select
                id="rv-employee"
                name="employee_id"
                required
                className={inputClass}
                defaultValue=""
              >
                <option value="" disabled>
                  Select employee
                </option>
                {staffOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name ?? s.email}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="rv-period">
                Review period
              </label>
              <input
                id="rv-period"
                name="review_period"
                required
                maxLength={120}
                className={inputClass}
                placeholder="e.g. 2026 Q1"
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="rv-rating">
                Rating (1–5)
              </label>
              <input
                id="rv-rating"
                name="rating"
                inputMode="numeric"
                className={inputClass}
                placeholder="Leave blank for draft"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className={labelClass} htmlFor="rv-goals">
                Goals
              </label>
              <textarea
                id="rv-goals"
                name="goals"
                rows={2}
                maxLength={8000}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="rv-strengths">
                Strengths
              </label>
              <textarea
                id="rv-strengths"
                name="strengths"
                rows={2}
                maxLength={8000}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="rv-improvements">
                Improvements
              </label>
              <textarea
                id="rv-improvements"
                name="improvements"
                rows={2}
                maxLength={8000}
                className={inputClass}
              />
            </div>
          </div>
          <button type="submit" className={buttonClass}>
            Create review
          </button>
        </form>
      )}

      {draftsICanEdit.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Draft reviews</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {draftsICanEdit.map((r) => (
              <form
                key={r.id}
                action={updateReviewDraft}
                className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5"
              >
                <input type="hidden" name="id" value={r.id} />
                <div className="flex items-center justify-between">
                  <p className="font-medium text-zinc-900">
                    {nameOf(r.employee_id)} · {r.review_period}
                  </p>
                  <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700">
                    {reviewStatusLabels[r.status]}
                  </span>
                </div>
                <div>
                  <label className={labelClass} htmlFor={`rating-${r.id}`}>
                    Rating (1–5, required to submit)
                  </label>
                  <input
                    id={`rating-${r.id}`}
                    name="rating"
                    defaultValue={r.rating ?? ""}
                    inputMode="numeric"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor={`goals-${r.id}`}>
                    Goals
                  </label>
                  <textarea
                    id={`goals-${r.id}`}
                    name="goals"
                    rows={2}
                    maxLength={8000}
                    defaultValue={r.goals ?? ""}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor={`strengths-${r.id}`}>
                    Strengths
                  </label>
                  <textarea
                    id={`strengths-${r.id}`}
                    name="strengths"
                    rows={2}
                    maxLength={8000}
                    defaultValue={r.strengths ?? ""}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor={`improvements-${r.id}`}>
                    Improvements
                  </label>
                  <textarea
                    id={`improvements-${r.id}`}
                    name="improvements"
                    rows={2}
                    maxLength={8000}
                    defaultValue={r.improvements ?? ""}
                    className={inputClass}
                  />
                </div>
                <div className="flex gap-2">
                  <button type="submit" className={buttonClass}>
                    Save draft
                  </button>
                </div>
              </form>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {draftsICanEdit.map((r) => (
              <form key={`submit-${r.id}`} action={submitReview}>
                <input type="hidden" name="id" value={r.id} />
                <button type="submit" className={smallButtonClass}>
                  Submit {nameOf(r.employee_id)} · {r.review_period}
                </button>
              </form>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">All reviews</h2>
        {visibleReviews.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600">
            No performance reviews yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
            <table className="min-w-full divide-y divide-zinc-200 text-sm">
              <thead className="bg-zinc-50 text-left text-xs font-medium uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Reviewer</th>
                  <th className="px-4 py-3">Rating</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {visibleReviews.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-medium text-zinc-900">
                      {nameOf(r.employee_id)}
                    </td>
                    <td className="px-4 py-3 text-zinc-700">
                      {r.review_period}
                    </td>
                    <td className="px-4 py-3 text-zinc-700">
                      {nameOf(r.reviewer_id)}
                    </td>
                    <td className="px-4 py-3 text-zinc-700">
                      {ratingLabel(r.rating)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700">
                        {reviewStatusLabels[r.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-500">
                      {r.submitted_at
                        ? new Date(r.submitted_at).toLocaleDateString()
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
