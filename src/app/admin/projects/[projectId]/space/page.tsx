import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { isClientProjectSpaceEnabled } from "@/lib/project-space/availability";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  ProjectSpaceCodeForm,
  ProjectSpaceSettingsForm,
  ProjectSpaceStageForm,
  ProjectSpaceThreadForm,
  RevokeProjectSpaceCodeForm,
} from "./forms";

export const instant = false;

export const metadata = {
  title: "Client Project Space | Quozira Workspace",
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

export default async function ProjectSpaceAdminPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  await io();
  const { projectId } = await params;
  const parsedId = z.uuid().safeParse(projectId);
  if (!parsedId.success || !isClientProjectSpaceEnabled()) notFound();

  await requireRole(["super_admin", "admin", "manager"]);
  const sessionClient = await createSupabaseServerClient();
  const [projectResult, permissionResult] = await Promise.all([
    sessionClient
      .from("projects")
      .select("id, name")
      .eq("id", parsedId.data)
      .maybeSingle(),
    sessionClient.rpc("can_manage_project", {
      target_project_id: parsedId.data,
    }),
  ]);
  if (projectResult.error) throw projectResult.error;
  if (permissionResult.error) throw permissionResult.error;
  if (!projectResult.data || !permissionResult.data) notFound();
  const project = projectResult.data;

  const adminClient = createSupabaseAdminClient();
  const [detailsResult, stagesResult, codesResult, threadsResult, filesResult] =
    await Promise.all([
      adminClient
        .from("project_space_details")
        .select("enabled, scope_included, scope_excluded, preview_path")
        .eq("project_id", project.id)
        .maybeSingle(),
      adminClient
        .from("project_space_stages")
        .select("id, stage_key, status, sort_order, summary, approved_at, approved_by_name")
        .eq("project_id", project.id)
        .order("sort_order"),
      adminClient
        .from("project_space_codes")
        .select("id, created_at, expires_at, revoked_at, last_used_at")
        .eq("project_id", project.id)
        .order("created_at", { ascending: false }),
      adminClient
        .from("project_space_threads")
        .select("id, thread_type, title, status, created_at, updated_at")
        .eq("project_id", project.id)
        .order("updated_at", { ascending: false }),
      adminClient
        .from("project_space_files")
        .select("id, original_filename, size_bytes, created_at")
        .eq("project_id", project.id)
        .order("created_at", { ascending: false }),
    ]);

  if (detailsResult.error) throw detailsResult.error;
  if (stagesResult.error) throw stagesResult.error;
  if (codesResult.error) throw codesResult.error;
  if (threadsResult.error) throw threadsResult.error;
  if (filesResult.error) throw filesResult.error;

  const threadIds = threadsResult.data.map((thread) => thread.id);
  const messagesResult =
    threadIds.length === 0
      ? { data: [], error: null }
      : await adminClient
          .from("project_space_messages")
          .select("id, thread_id, body, is_internal, created_by_session_id, created_at")
          .in("thread_id", threadIds)
          .order("created_at");
  if (messagesResult.error) throw messagesResult.error;

  const messagesByThread = new Map<string, typeof messagesResult.data>();
  for (const message of messagesResult.data) {
    const messages = messagesByThread.get(message.thread_id) ?? [];
    messages.push(message);
    messagesByThread.set(message.thread_id, messages);
  }

  const details = detailsResult.data;
  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <Link
          className="inline-flex min-h-11 items-center text-sm font-medium text-slate-700 underline underline-offset-4"
          href={`/admin/projects/${project.id}`}
        >
          Back to project
        </Link>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-500">
          Client Project Space
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-[var(--brand-navy)]">
          {project.name}
        </h1>
      </header>

      <section className="space-y-5 rounded-2xl border border-[var(--brand-border)] bg-white p-5 shadow-sm sm:p-6">
        <div>
          <h2 className="text-lg font-semibold">Space settings</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            A preview path is only served through the protected preview gateway.
            It is not shown as a direct upstream URL.
          </p>
        </div>
        <ProjectSpaceSettingsForm
          enabled={details?.enabled ?? false}
          previewPath={details?.preview_path ?? null}
          projectId={project.id}
          scopeExcluded={details?.scope_excluded ?? ""}
          scopeIncluded={details?.scope_included ?? ""}
        />
      </section>

      <section className="space-y-5 rounded-2xl border border-[var(--brand-border)] bg-white p-5 shadow-sm sm:p-6">
        <div>
          <h2 className="text-lg font-semibold">Client access code</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Generating a new code immediately revokes the previous code and its
            sessions. Share the new code with the client through your approved
            channel.
          </p>
        </div>
        <ProjectSpaceCodeForm projectId={project.id} />
        {codesResult.data.length === 0 ? (
          <p className="text-sm text-slate-600">No access codes have been issued.</p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {codesResult.data.map((code) => {
              const isRevoked = code.revoked_at !== null;
              return (
                <li
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  key={code.id}
                >
                  <div className="space-y-1 text-sm">
                    <p className="font-medium">
                      {isRevoked ? "Revoked" : "Issued"}
                    </p>
                    <p className="text-slate-600">
                      Expires {new Date(code.expires_at).toLocaleString()}
                    </p>
                    <p className="text-xs text-slate-500">
                      {code.last_used_at
                        ? `Last used ${new Date(code.last_used_at).toLocaleString()}`
                        : "Not used yet"}
                    </p>
                  </div>
                  {!isRevoked && (
                    <RevokeProjectSpaceCodeForm
                      codeId={code.id}
                      projectId={project.id}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="space-y-5 rounded-2xl border border-[var(--brand-border)] bg-white p-5 shadow-sm sm:p-6">
        <div>
          <h2 className="text-lg font-semibold">Stages and progress</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Mark a stage as ready for approval to show the client an approval
            control. Client approvals are recorded separately and cannot be
            entered by staff.
          </p>
        </div>
        {stagesResult.data.length === 0 ? (
          <p className="text-sm text-slate-600">
            Stage rows are created when settings are saved or a code is issued.
          </p>
        ) : (
          <ol className="space-y-4">
            {stagesResult.data.map((stage) => (
              <li
                className="space-y-3 rounded-xl border border-slate-200 p-4"
                key={stage.id}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">{stageLabels[stage.stage_key]}</h3>
                  <p className="text-sm text-slate-600">
                    {stage.status.replaceAll("_", " ")}
                    {stage.approved_at
                      ? ` · approved by ${stage.approved_by_name ?? "code holder"}`
                      : ""}
                  </p>
                </div>
                <ProjectSpaceStageForm
                  projectId={project.id}
                  stage={{
                    id: stage.id,
                    status: stage.status,
                    summary: stage.summary,
                  }}
                />
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="space-y-5 rounded-2xl border border-[var(--brand-border)] bg-white p-5 shadow-sm sm:p-6">
        <div>
          <h2 className="text-lg font-semibold">Comments and change requests</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Internal notes are excluded from the client view and cannot be
            created by a project access code.
          </p>
        </div>
        {threadsResult.data.length === 0 ? (
          <p className="text-sm text-slate-600">No comments or change requests yet.</p>
        ) : (
          <ul className="space-y-5">
            {threadsResult.data.map((thread) => (
              <li
                className="space-y-4 rounded-xl border border-slate-200 p-4"
                key={thread.id}
              >
                <header className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {thread.thread_type === "change_request"
                        ? "Change request"
                        : "Comment"}
                    </p>
                    <h3 className="mt-1 font-semibold">{thread.title}</h3>
                  </div>
                  <p className="text-sm text-slate-600">
                    {threadStatusLabels[thread.status]}
                  </p>
                </header>
                <ol className="space-y-3">
                  {(messagesByThread.get(thread.id) ?? []).map((message) => (
                    <li
                      className={`rounded-lg p-3 ${
                        message.is_internal
                          ? "border border-amber-200 bg-amber-50"
                          : "bg-slate-50"
                      }`}
                      key={message.id}
                    >
                      <p className="text-xs font-semibold text-slate-600">
                        {message.is_internal
                          ? "Internal note"
                          : message.created_by_session_id
                            ? "Client"
                            : "Quozira team"}
                      </p>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6">
                        {message.body}
                      </p>
                    </li>
                  ))}
                </ol>
                <ProjectSpaceThreadForm
                  projectId={project.id}
                  thread={{ id: thread.id, status: thread.status }}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-4 rounded-2xl border border-[var(--brand-border)] bg-white p-5 shadow-sm sm:p-6">
        <div>
          <h2 className="text-lg font-semibold">Shared files</h2>
          <p className="mt-1 text-sm text-slate-600">
            PDF, JPEG, or PNG files up to 5 MB are stored privately.
          </p>
        </div>
        <form
          action="/api/project-space/files"
          className="flex flex-wrap items-end gap-3"
          encType="multipart/form-data"
          method="post"
        >
          <input name="projectId" type="hidden" value={project.id} />
          <label className="grid gap-1 text-sm font-medium">
            Choose a file
            <input
              accept="application/pdf,image/jpeg,image/png"
              className="min-h-11 max-w-full rounded-lg border border-slate-300 p-2 text-sm"
              name="attachment"
              required
              type="file"
            />
          </label>
          <button
            className="min-h-11 rounded-lg bg-[var(--brand-navy)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--brand-navy-deep)]"
            type="submit"
          >
            Upload file
          </button>
        </form>
        {filesResult.data.length === 0 ? (
          <p className="text-sm text-slate-600">No shared files.</p>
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
    </div>
  );
}
