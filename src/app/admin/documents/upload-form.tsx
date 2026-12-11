"use client";

import { useActionState, useState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import { uploadDocument, type DocumentActionState } from "./actions";

const initialState: DocumentActionState = {};

export function DocumentUploadForm({
  clients,
  projects,
}: {
  clients: { id: string; name: string }[];
  projects: { id: string; name: string; clientId: string }[];
}) {
  const [state, action, pending] = useActionState(uploadDocument, initialState);
  const [clientId, setClientId] = useState("");
  const filteredProjects = projects.filter((project) => project.clientId === clientId);

  return (
    <form action={action} aria-busy={pending} className="space-y-4 rounded-lg border border-zinc-200 bg-white p-5" encType="multipart/form-data">
      <h2 className="text-lg font-semibold">Upload document</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span>Title</span>
          <input className="min-h-11 w-full rounded-lg border border-zinc-300 px-3" name="title" maxLength={200} required />
        </label>
        <label className="space-y-1 text-sm">
          <span>Category</span>
          <select className="min-h-11 w-full rounded-lg border border-zinc-300 px-3" name="category" required>
            <option value="deliverable">Deliverable</option>
            <option value="report">Report</option>
            <option value="proposal">Proposal</option>
            <option value="contract">Contract</option>
            <option value="evidence">Evidence</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span>Client</span>
          <select className="min-h-11 w-full rounded-lg border border-zinc-300 px-3" name="clientId" onChange={(event) => setClientId(event.target.value)} required>
            <option value="">Choose client</option>
            {clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span>Project</span>
          <select className="min-h-11 w-full rounded-lg border border-zinc-300 px-3" name="projectId" defaultValue="">
            <option value="">Client-wide</option>
            {filteredProjects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </select>
        </label>
      </div>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input name="clientVisible" type="checkbox" />
        Make this document visible to the client
      </label>
      <label className="block space-y-1 text-sm">
        <span>File</span>
        <input accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png" className="block w-full rounded-lg border border-zinc-300 p-2" name="document" required type="file" />
      </label>
      <FormFeedback message={state.message} success={state.success} />
      <button className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-60" disabled={pending} type="submit">
        {pending ? "Uploading..." : "Upload document"}
      </button>
    </form>
  );
}
