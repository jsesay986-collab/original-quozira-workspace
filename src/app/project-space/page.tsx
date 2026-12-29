import Link from "next/link";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { isClientProjectSpaceEnabled } from "@/lib/project-space/availability";
import { getProjectSpaceSession } from "@/lib/project-space/security";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const instant = false;

export const metadata = {
  title: "Client Project Space | Quozira",
  robots: { index: false, follow: false },
};

const stageLabels: Record<string, string> = {
  planning: "Planning",
  design: "Design",
  development: "Development",
  testing: "Testing",
  launch: "Launch",
};

const threadStatusLabels: Record<string, string> = {
  open: "Open",
  reviewing: "Reviewing",
  accepted: "Accepted",
  declined: "Declined",
  completed: "Completed",
  closed: "Closed",
};

export default async function ProjectSpacePage({
  searchParams,
}: {
  searchParams: Promise<{
    invalid?: string;
    sent?: string;
    upload?: string;
    approval?: string;
  }>;
}) {
  await io();
  if (!isClientProjectSpaceEnabled()) redirect("/project-access");
  const session = await getProjectSpaceSession();
  if (!session) redirect("/project-access");

  const adminClient = createSupabaseAdminClient();
  const [projectResult, detailsResult, stagesResult, threadsResult, filesResult] =
    await Promise.all([
      adminClient
        .from("projects")
        .select("id, name, status, progress_percent, due_date")
        .eq("id", session.projectId)
        .maybeSingle(),
      adminClient
        .from("project_space_details")
        .select("enabled, scope_included, scope_excluded, preview_path")
        .eq("project_id", session.projectId)
        .maybeSingle(),
      adminClient
        .from("project_space_stages")
        .select("id, stage_key, status, sort_order, summary, approved_at, approved_by_name")
        .eq("project_id", session.projectId)
        .order("sort_order"),
      adminClient
        .from("project_space_threads")
        .select("id, thread_type, title, status, created_at, updated_at")
        .eq("project_id", session.projectId)
        .order("updated_at", { ascending: false }),
      adminClient
        .from("project_space_files")
        .select("id, original_filename, size_bytes, created_at")
        .eq("project_id", session.projectId)
        .order("created_at", { ascending: false }),
    ]);

  if (projectResult.error) throw projectResult.error;
  if (detailsResult.error) throw detailsResult.error;
  if (stagesResult.error) throw stagesResult.error;
  if (threadsResult.error) throw threadsResult.error;
  if (filesResult.error) throw filesResult.error;
  if (!projectResult.data || !detailsResult.data?.enabled) redirect("/project-access");

  const threadIds = threadsResult.data.map((thread) => thread.id);
  const messagesResult =
    threadIds.length === 0
      ? { data: [], error: null }
      : await adminClient
          .from("project_space_messages")
          .select("id, thread_id, body, created_by_session_id, created_at")
          .in("thread_id", threadIds)
          .eq("is_internal", false)
          .order("created_at");
  if (messagesResult.error) throw messagesResult.error;

  const messagesByThread = new Map<string, typeof messagesResult.data>();
  for (const message of messagesResult.data) {
    const messages = messagesByThread.get(message.thread_id) ?? [];
    messages.push(message);
    messagesByThread.set(message.thread_id, messages);
  }
  const query = await searchParams;

  return (
    <main className="flex-1 bg-[var(--brand-surface)] px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="flex flex-wrap items-start justify-between gap-5">
          <div className="space-y-2">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[var(--brand-blue)]">
              Quozira Client Project Space
            </p>
            <h1 className="text-3xl font-semibold tracking-tight text-[var(--brand-navy)]">
              {projectResult.data.name}
            </h1>
            <p className="text-sm text-slate-600">
              Project progress: {projectResult.data.progress_percent}%
              {projectResult.data.due_date
                ? ` · Target date ${projectResult.data.due_date}`
                : ""}
            </p>
          </div>
          <form action="/api/project-space/logout" method="post">
            <button
              className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              type="submit"
            >
              End project session
            </button>
          </form>
        </header>

        {query.invalid === "1" && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="status">
            Check the request details and try again.
          </p>
        )}
        {query.sent === "1" && (
          <p className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900" role="status">
            Your message was added to the project conversation.
          </p>
        )}
        {query.upload === "complete" && (
          <p className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900" role="status">
            Your file was added to the shared project files.
          </p>
        )}
        {query.approval === "complete" && (
          <p className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900" role="status">
            Your stage approval was recorded.
          </p>
        )}
        {query.approval === "unavailable" && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="status">
            That stage is not currently awaiting approval.
          </p>
        )}

        <section className="grid gap-5 md:grid-cols-2">
          <article className="space-y-3 rounded-2xl border border-[var(--brand-border)] bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-[var(--brand-navy)]">
              Included in scope
            </h2>
            <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">
              {detailsResult.data.scope_included || "The project team has not added scope details yet."}
            </p>
          </article>
          <article className="space-y-3 rounded-2xl border border-[var(--brand-border)] bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-[var(--brand-navy)]">
              Not included in scope
            </h2>
            <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">
              {detailsResult.data.scope_excluded || "No exclusions have been added yet."}
            </p>
          </article>
        </section>

        <section className="space-y-4 rounded-2xl border border-[var(--brand-border)] bg-white p-5 shadow-sm sm:p-6">
          <div>
            <h2 className="text-xl font-semibold text-[var(--brand-navy)]">Stages and progress</h2>
            <p className="mt-1 text-sm text-slate-600">
              Your project team updates the stage status. You can approve only
              stages marked ready for approval.
            </p>
          </div>
          {stagesResult.data.length === 0 ? (
            <p className="text-sm text-slate-600">No project stages are available yet.</p>
          ) : (
            <ol className="space-y-3">
              {stagesResult.data.map((stage) => (
                <li
                  className="rounded-xl border border-slate-200 p-4"
                  key={stage.id}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold">{stageLabels[stage.stage_key]}</h3>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold capitalize text-slate-700">
                      {stage.status.replaceAll("_", " ")}
                    </span>
                  </div>
                  {stage.summary && (
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                      {stage.summary}
                    </p>
                  )}
                  {stage.status === "approved" && stage.approved_at && (
                    <p className="mt-2 text-xs text-slate-500">
                      Approved by {stage.approved_by_name ?? "the project code holder"} on{" "}
                      {new Date(stage.approved_at).toLocaleDateString()}.
                    </p>
                  )}
                  {stage.status === "awaiting_approval" && (
                    <form
                      action="/api/project-space/stages/approve"
                      className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]"
                      method="post"
                    >
                      <input name="stageId" type="hidden" value={stage.id} />
                      <label className="grid gap-1 text-sm font-medium">
                        Your name for the approval record
                        <input
                          autoComplete="name"
                          className="min-h-11 rounded-lg border border-slate-300 px-3"
                          maxLength={120}
                          name="approverName"
                          required
                        />
                      </label>
                      <button
                        className="min-h-11 self-end rounded-lg bg-[var(--brand-navy)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--brand-navy-deep)]"
                        type="submit"
                      >
                        Approve stage
                      </button>
                    </form>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--brand-border)] bg-white p-5 shadow-sm sm:p-6">
          <div>
            <h2 className="text-lg font-semibold text-[var(--brand-navy)]">Website or app preview</h2>
            <p className="mt-1 text-sm text-slate-600">
              Preview content is delivered through Quozira’s protected gateway.
              The upstream preview address is not shared with the browser.
            </p>
          </div>
          {detailsResult.data.preview_path ? (
            <Link
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--brand-navy)] px-4 py-2 text-sm font-semibold text-[var(--brand-navy)] hover:bg-slate-50"
              href="/project-space/preview"
            >
              Open protected preview
            </Link>
          ) : (
            <p className="text-sm text-slate-500">A preview is not available yet.</p>
          )}
        </section>

        <section className="space-y-4 rounded-2xl border border-[var(--brand-border)] bg-white p-5 shadow-sm sm:p-6">
          <div>
            <h2 className="text-xl font-semibold text-[var(--brand-navy)]">Shared files</h2>
            <p className="mt-1 text-sm text-slate-600">
              Share project files privately with your Quozira team.
            </p>
          </div>
          <form
            action="/api/project-space/files"
            className="flex flex-wrap items-end gap-3"
            encType="multipart/form-data"
            method="post"
          >
            <input name="projectId" type="hidden" value={session.projectId} />
            <label className="grid gap-1 text-sm font-medium">
              Add a file (PDF, JPEG, or PNG; up to 5 MB)
              <input
                accept="application/pdf,image/jpeg,image/png"
                className="min-h-11 max-w-full rounded-lg border border-slate-300 p-2 text-sm"
                name="attachment"
                required
                type="file"
              />
            </label>
            <button
              className="min-h-11 rounded-lg border border-[var(--brand-navy)] px-4 py-2 text-sm font-semibold text-[var(--brand-navy)] hover:bg-slate-50"
              type="submit"
            >
              Upload file
            </button>
          </form>
          {filesResult.data.length === 0 ? (
            <p className="text-sm text-slate-600">No shared files have been added.</p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {filesResult.data.map((file) => (
                <li
                  className="flex flex-wrap items-center justify-between gap-3 p-3"
                  key={file.id}
                >
                  <span className="text-sm font-medium">{file.original_filename}</span>
                  <a
                    className="text-sm font-semibold text-blue-800 underline"
                    href={`/api/project-space/files/${file.id}`}
                  >
                    Download ({Math.ceil(file.size_bytes / 1024)} KB)
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-5 rounded-2xl border border-[var(--brand-border)] bg-white p-5 shadow-sm sm:p-6">
          <div>
            <h2 className="text-xl font-semibold text-[var(--brand-navy)]">
              Comments and change requests
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Your messages are shared with the project team. Internal team
              notes are not shown here.
            </p>
          </div>
          {threadsResult.data.length > 0 && (
            <ul className="space-y-5">
              {threadsResult.data.map((thread) => (
                <li
                  className="space-y-4 rounded-xl border border-slate-200 p-4"
                  key={thread.id}
                >
                  <header className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {thread.thread_type === "change_request" ? "Change request" : "Comment"}
                      </p>
                      <h3 className="mt-1 font-semibold">{thread.title}</h3>
                    </div>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                      {threadStatusLabels[thread.status]}
                    </span>
                  </header>
                  <ol className="space-y-3">
                    {(messagesByThread.get(thread.id) ?? []).map((message) => (
                      <li className="rounded-lg bg-slate-50 p-3" key={message.id}>
                        <p className="text-xs font-semibold text-slate-600">
                          {message.created_by_session_id ? "You" : "Quozira team"}
                        </p>
                        <p className="mt-2 whitespace-pre-wrap text-sm leading-6">
                          {message.body}
                        </p>
                        <time className="mt-2 block text-xs text-slate-500" dateTime={message.created_at}>
                          {new Date(message.created_at).toLocaleString()}
                        </time>
                      </li>
                    ))}
                  </ol>
                  {thread.status !== "closed" && (
                    <form action="/api/project-space/replies" className="space-y-3" method="post">
                      <input name="threadId" type="hidden" value={thread.id} />
                      <label className="grid gap-1 text-sm font-medium">
                        Add a reply
                        <textarea
                          className="rounded-lg border border-slate-300 p-3"
                          maxLength={8000}
                          name="body"
                          required
                          rows={3}
                        />
                      </label>
                      <button
                        className="min-h-11 rounded-lg border border-[var(--brand-navy)] px-4 py-2 text-sm font-semibold text-[var(--brand-navy)] hover:bg-slate-50"
                        type="submit"
                      >
                        Reply
                      </button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
          <form action="/api/project-space/threads" className="space-y-3 border-t border-slate-200 pt-5" method="post">
            <h3 className="font-semibold">Start a conversation</h3>
            <label className="grid max-w-sm gap-1 text-sm font-medium">
              Type
              <select className="min-h-11 rounded-lg border border-slate-300 px-3" name="type">
                <option value="comment">Comment</option>
                <option value="change_request">Change request</option>
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Subject
              <input
                className="min-h-11 rounded-lg border border-slate-300 px-3"
                maxLength={200}
                name="title"
                required
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Message
              <textarea
                className="rounded-lg border border-slate-300 p-3"
                maxLength={8000}
                name="body"
                required
                rows={4}
              />
            </label>
            <button
              className="min-h-11 rounded-lg bg-[var(--brand-navy)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--brand-navy-deep)]"
              type="submit"
            >
              Send to project team
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
