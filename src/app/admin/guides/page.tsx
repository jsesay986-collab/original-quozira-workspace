import { requireAdminProfile } from "@/lib/auth/guards";
import { Card, PageHeader, StatusBadge } from "@/components/ui";
import { workspaceGuides } from "@/lib/workspace-guides";

export const metadata = {
  title: "Workspace guides | Quozira Workspace",
};

export default async function WorkspaceGuidesPage() {
  await requireAdminProfile();

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Administration"
        title="Workspace guides"
        description="The approved go-live queue and operational planning records, protected by administrator access."
      />

      <Card className="border-amber-200 bg-amber-50 p-5">
        <p className="text-sm leading-6 text-amber-950">
          Planning documents are not legal, accounting or operational approval.
          No hosted setting or business data changes until the listed owner or professional review stop is complete.
        </p>
      </Card>

      <section className="grid gap-4 lg:grid-cols-2">
        {workspaceGuides.map((guide) => (
          <Card key={guide.id} className="space-y-3 p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                {guide.number && (
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Go-live item {guide.number}
                  </p>
                )}
                <h2 className="mt-1 text-lg font-semibold text-slate-950">{guide.title}</h2>
              </div>
              <StatusBadge status={guide.status} />
            </div>
            <p className="text-sm leading-6 text-slate-600">{guide.description}</p>
          </Card>
        ))}
      </section>
    </div>
  );
}
