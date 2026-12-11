import { Suspense } from "react";
import { requireAdminProfile } from "@/lib/auth/guards";
import { getWorkspaceSettings } from "@/lib/admin/settings";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { WorkspaceSettingsForm } from "./settings-form";
import { PageHeader } from "@/components/ui";

export const instant = false;

export const metadata = {
  title: "Workspace settings | Quozira Workspace",
};

export default function WorkspaceSettingsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading settings...</p>}>
      <WorkspaceSettingsContent />
    </Suspense>
  );
}

async function WorkspaceSettingsContent() {
  await requireAdminProfile();
  const supabase = await createSupabaseServerClient();
  const settings = await getWorkspaceSettings(supabase);

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Administration"
        title="Workspace settings"
        description="Update workspace details and defaults. Values are private to administrators and are not used to send email or process payments."
      />
      <WorkspaceSettingsForm settings={settings} />
    </div>
  );
}
