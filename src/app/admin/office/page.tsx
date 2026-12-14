import { io } from "next/cache";
import { notFound } from "next/navigation";
import {
  addAttendee,
  createMeeting,
  deleteMeeting,
  removeAttendee,
  updateMeetingStatus,
  updateRsvp,
} from "@/app/admin/office/actions";
import { requireStaffProfile } from "@/lib/auth/guards";
import { isOfficeAdminEnabled } from "@/lib/office/availability";
import {
  canManageOffice,
  meetingStatusLabels,
  rsvpLabels,
} from "@/lib/office/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type MeetingsPageProps = PageProps<"/admin/office">;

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

export default async function MeetingsPage({
  searchParams,
}: MeetingsPageProps) {
  await io();
  const params = await searchParams;
  if (!isOfficeAdminEnabled()) notFound();

  const profile = await requireStaffProfile();
  const manager = canManageOffice(profile.role);
  const supabase = await createSupabaseServerClient();

  const meetingsResult = await supabase
    .from("office_meetings")
    .select("*")
    .order("starts_at", { ascending: false })
    .limit(200);

  if (meetingsResult.error) throw meetingsResult.error;
  const meetings = meetingsResult.data;

  const attendeesResult = await supabase
    .from("office_meeting_attendees")
    .select("*")
    .limit(2000);

  if (attendeesResult.error) throw attendeesResult.error;
  const attendees = attendeesResult.data;

  const profileIds = new Set<string>();
  for (const m of meetings) profileIds.add(m.organizer_id);
  for (const a of attendees) profileIds.add(a.profile_id);

  const profilesById = new Map<
    string,
    { id: string; full_name: string | null; email: string; role: string }
  >();
  if (profileIds.size > 0) {
    const { data: profiles, error } = await supabase
      .from("profiles")
      .select("id, full_name, email, role")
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
    staffOptions = (staff ?? []).filter((s) => s.id !== profile.id);
  }

  const attendeesByMeeting = new Map<string, typeof attendees>();
  for (const a of attendees) {
    const list = attendeesByMeeting.get(a.meeting_id) ?? [];
    list.push(a);
    attendeesByMeeting.set(a.meeting_id, list);
  }

  const nameOf = (id: string) =>
    profilesById.get(id)?.full_name ?? profilesById.get(id)?.email ?? id;

  const now = new Date().getTime();
  const upcoming = meetings.filter(
    (m) => m.status === "scheduled" && Date.parse(m.starts_at) >= now
  );
  const past = meetings.filter(
    (m) =>
      m.status !== "scheduled" || Date.parse(m.starts_at) < now
  );

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Office
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Meetings &amp; calendar
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
          Schedule meetings, invite staff, and track RSVPs. Organizers manage
          their own meetings; managers and admins can manage all of them.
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

      <form
        action={createMeeting}
        className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5"
      >
        <h2 className="text-base font-semibold">Schedule a meeting</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <label className={labelClass} htmlFor="mt-title">
              Title
            </label>
            <input
              id="mt-title"
              name="title"
              required
              maxLength={200}
              className={inputClass}
              placeholder="e.g. Sprint planning"
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="mt-start">
              Starts
            </label>
            <input
              id="mt-start"
              name="starts_at"
              type="datetime-local"
              required
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="mt-end">
              Ends
            </label>
            <input
              id="mt-end"
              name="ends_at"
              type="datetime-local"
              required
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="mt-location">
              Location
            </label>
            <input
              id="mt-location"
              name="location"
              maxLength={300}
              className={inputClass}
              placeholder="Room or address"
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="mt-link">
              Meeting link
            </label>
            <input
              id="mt-link"
              name="meeting_link"
              type="url"
              maxLength={500}
              className={inputClass}
              placeholder="https://…"
            />
          </div>
        </div>
        <div>
          <label className={labelClass} htmlFor="mt-description">
            Description
          </label>
          <textarea
            id="mt-description"
            name="description"
            rows={2}
            maxLength={8000}
            className={inputClass}
          />
        </div>
        {staffOptions.length > 0 && (
          <fieldset>
            <legend className={labelClass}>Invite staff</legend>
            <div className="grid max-h-40 gap-1 overflow-y-auto rounded-lg border border-zinc-200 p-3 sm:grid-cols-2 lg:grid-cols-3">
              {staffOptions.map((s) => (
                <label
                  key={s.id}
                  className="flex items-center gap-2 text-sm text-zinc-700"
                >
                  <input
                    type="checkbox"
                    name="attendee_ids"
                    value={s.id}
                    className="h-4 w-4 rounded border-zinc-300"
                  />
                  {s.full_name ?? s.email}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <button type="submit" className={buttonClass}>
          Schedule meeting
        </button>
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Upcoming</h2>
        {upcoming.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600">
            No upcoming meetings.
          </p>
        ) : (
          <ul className="space-y-3">
            {upcoming.map((m) => {
              const list = attendeesByMeeting.get(m.id) ?? [];
              const mine = list.find((a) => a.profile_id === profile.id);
              const canManage = m.organizer_id === profile.id || manager;
              return (
                <li
                  key={m.id}
                  className="rounded-xl border border-zinc-200 bg-white p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-zinc-900">{m.title}</p>
                      <p className="mt-1 text-sm text-zinc-600">
                        {new Date(m.starts_at).toLocaleString()} →{" "}
                        {new Date(m.ends_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                        {m.location ? ` · ${m.location}` : ""}
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">
                        Organized by {nameOf(m.organizer_id)} ·{" "}
                        {meetingStatusLabels[m.status]}
                        {m.meeting_link ? (
                          <>
                            {" · "}
                            <a
                              href={m.meeting_link}
                              target="_blank"
                              rel="noreferrer"
                              className="text-blue-600 hover:underline"
                            >
                              Join link
                            </a>
                          </>
                        ) : null}
                      </p>
                      {m.description && (
                        <p className="mt-2 text-sm text-zinc-600">
                          {m.description}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {mine && m.status === "scheduled" && (
                        <form action={updateRsvp} className="flex gap-1">
                          <input type="hidden" name="id" value={mine.id} />
                          <input type="hidden" name="rsvp" value="accepted" />
                          <button
                            type="submit"
                            className={
                              mine.rsvp === "accepted"
                                ? "rounded-md bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-800"
                                : smallButtonClass
                            }
                          >
                            Accept
                          </button>
                        </form>
                      )}
                      {mine && m.status === "scheduled" && (
                        <form action={updateRsvp}>
                          <input type="hidden" name="id" value={mine.id} />
                          <input type="hidden" name="rsvp" value="declined" />
                          <button type="submit" className={smallButtonClass}>
                            Decline
                          </button>
                        </form>
                      )}
                      {mine && (
                        <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700">
                          You: {rsvpLabels[mine.rsvp]}
                        </span>
                      )}
                      {canManage && m.status === "scheduled" && (
                        <>
                          <form action={updateMeetingStatus}>
                            <input type="hidden" name="id" value={m.id} />
                            <input
                              type="hidden"
                              name="status"
                              value="completed"
                            />
                            <button type="submit" className={smallButtonClass}>
                              Complete
                            </button>
                          </form>
                          <form action={updateMeetingStatus}>
                            <input type="hidden" name="id" value={m.id} />
                            <input
                              type="hidden"
                              name="status"
                              value="cancelled"
                            />
                            <button
                              type="submit"
                              className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                            >
                              Cancel
                            </button>
                          </form>
                        </>
                      )}
                      {manager && (
                        <form action={deleteMeeting}>
                          <input type="hidden" name="id" value={m.id} />
                          <button
                            type="submit"
                            className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                          >
                            Delete
                          </button>
                        </form>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 border-t border-zinc-100 pt-3">
                    <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500">
                      Attendees ({list.length})
                    </p>
                    <ul className="flex flex-wrap gap-2">
                      {list.map((a) => (
                        <li
                          key={a.id}
                          className="flex items-center gap-2 rounded-full bg-zinc-50 px-3 py-1 text-xs text-zinc-700"
                        >
                          {nameOf(a.profile_id)}
                          <span className="text-zinc-400">
                            {rsvpLabels[a.rsvp]}
                          </span>
                          {(canManage || a.profile_id === profile.id) &&
                            m.status === "scheduled" && (
                              <form action={removeAttendee}>
                                <input type="hidden" name="id" value={a.id} />
                                <button
                                  type="submit"
                                  className="text-zinc-400 hover:text-red-600"
                                  aria-label={`Remove ${nameOf(a.profile_id)}`}
                                >
                                  ×
                                </button>
                              </form>
                            )}
                        </li>
                      ))}
                    </ul>
                    {canManage && m.status === "scheduled" && (
                      <form
                        action={addAttendee}
                        className="mt-3 flex items-center gap-2"
                      >
                        <input type="hidden" name="meeting_id" value={m.id} />
                        <select
                          name="profile_id"
                          required
                          className="rounded-md border border-zinc-300 px-2 py-1 text-xs"
                          defaultValue=""
                        >
                          <option value="" disabled>
                            Add attendee…
                          </option>
                          {staffOptions
                            .filter(
                              (s) =>
                                !list.some((a) => a.profile_id === s.id)
                            )
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.full_name ?? s.email}
                              </option>
                            ))}
                        </select>
                        <button type="submit" className={smallButtonClass}>
                          Add
                        </button>
                      </form>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {past.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Past &amp; closed</h2>
          <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
            <table className="min-w-full divide-y divide-zinc-200 text-sm">
              <thead className="bg-zinc-50 text-left text-xs font-medium uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="px-4 py-3">Meeting</th>
                  <th className="px-4 py-3">When</th>
                  <th className="px-4 py-3">Organizer</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Attendees</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {past.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-medium text-zinc-900">
                      {m.title}
                    </td>
                    <td className="px-4 py-3 text-zinc-700">
                      {new Date(m.starts_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-zinc-700">
                      {nameOf(m.organizer_id)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700">
                        {meetingStatusLabels[m.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-zinc-700">
                      {(attendeesByMeeting.get(m.id) ?? []).length}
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
