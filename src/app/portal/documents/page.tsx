import { Suspense } from "react";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { requireClientProfile } from "@/lib/auth/guards";
import { isPhase8Enabled } from "@/lib/phase8/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";

export const instant = false;

export default function PortalDocumentsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading documents...</p>}>
      <PortalDocumentsContent />
    </Suspense>
  );
}

async function PortalDocumentsContent() {
  await io();
  if (!isPhase8Enabled()) notFound();
  await requireClientProfile();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("client_documents")
    .select("id,title,category,created_at")
    .eq("visibility", "client_visible")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Client Portal"
        title="Documents"
        description="Client-visible files shared by your Workspace team."
      />
      {data.length === 0 ? (
        <EmptyState title="No documents" description="Shared documents will appear here." />
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-zinc-100">
            {data.map((document) => (
              <li className="flex items-center justify-between gap-4 px-5 py-4" key={document.id}>
                <div>
                  <a className="font-medium underline" href={`/api/phase8/documents/${document.id}/download`}>
                    {document.title}
                  </a>
                  <p className="mt-1 text-xs text-zinc-500">
                    {document.category.replaceAll("_", " ")}
                  </p>
                </div>
                <StatusBadge status="Client visible" />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
