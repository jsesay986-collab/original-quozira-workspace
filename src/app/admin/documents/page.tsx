import { Suspense } from "react";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/guards";
import { isPhase8Enabled } from "@/lib/phase8/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { DocumentUploadForm } from "./upload-form";

export const instant = false;

export default function AdminDocumentsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading documents...</p>}>
      <AdminDocumentsContent />
    </Suspense>
  );
}

async function AdminDocumentsContent() {
  await io();
  if (!isPhase8Enabled()) notFound();
  await requireRole(["super_admin", "admin", "manager", "employee"]);
  const supabase = await createSupabaseServerClient();
  const [documentsResult, clientsResult, projectsResult] = await Promise.all([
    supabase
      .from("client_documents")
      .select("id,title,category,visibility,project_id,client_id,created_at")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("clients").select("id,company_name").order("company_name"),
    supabase.from("projects").select("id,name,client_id").order("name"),
  ]);
  if (documentsResult.error) throw documentsResult.error;
  if (clientsResult.error) throw clientsResult.error;
  if (projectsResult.error) throw projectsResult.error;

  const clientNames = new Map(clientsResult.data.map((client) => [client.id, client.company_name]));
  const projectNames = new Map(projectsResult.data.map((project) => [project.id, project.name]));

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Workspace"
        title="Client documents"
        description="Upload deliverables and control whether clients can see each document."
      />
      <DocumentUploadForm
        clients={clientsResult.data.map((client) => ({ id: client.id, name: client.company_name }))}
        projects={projectsResult.data.map((project) => ({
          id: project.id,
          name: project.name,
          clientId: project.client_id,
        }))}
      />
      {documentsResult.data.length === 0 ? (
        <EmptyState title="No documents" description="Upload the first client document." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 text-xs uppercase tracking-wide text-zinc-500">
              <tr>
                <th className="px-4 py-3">Document</th>
                <th className="px-4 py-3">Client</th>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Visibility</th>
              </tr>
            </thead>
            <tbody>
              {documentsResult.data.map((document) => (
                <tr className="border-b border-zinc-100 last:border-0" key={document.id}>
                  <td className="px-4 py-3 font-medium">
                    <a className="underline" href={`/api/phase8/documents/${document.id}/download`}>
                      {document.title}
                    </a>
                  </td>
                  <td className="px-4 py-3">{clientNames.get(document.client_id) ?? "Unknown"}</td>
                  <td className="px-4 py-3">{document.project_id ? projectNames.get(document.project_id) ?? "Unknown" : "Client-wide"}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={document.visibility === "client_visible" ? "Client visible" : "Internal"} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
