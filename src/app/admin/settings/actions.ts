"use server";

import { requireAdminProfile } from "@/lib/auth/guards";
import { recordAuditEvent } from "@/lib/auth/audit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getWorkspaceSettings,
  toWorkspaceSettingRows,
  workspaceSettingsSchema,
  type WorkspaceSettings,
} from "@/lib/admin/settings";

export type WorkspaceSettingsActionState = {
  errors?: Partial<Record<keyof WorkspaceSettings, string>>;
  message?: string;
};

export async function saveWorkspaceSettings(
  _previousState: WorkspaceSettingsActionState,
  formData: FormData
): Promise<WorkspaceSettingsActionState> {
  const profile = await requireAdminProfile();
  const parsed = workspaceSettingsSchema.safeParse(
    Object.fromEntries(
      Object.keys(workspaceSettingsSchema.shape).map((field) => [
        field,
        formData.get(field),
      ])
    )
  );

  if (!parsed.success) {
    const errors: NonNullable<WorkspaceSettingsActionState["errors"]> = {};

    for (const issue of parsed.error.issues) {
      const field = issue.path[0];

      if (
        field === "companyName" ||
        field === "legalName" ||
        field === "billingEmail" ||
        field === "phone" ||
        field === "address" ||
        field === "supportHours" ||
        field === "supportEmail" ||
        field === "financeEmail" ||
        field === "currency" ||
        field === "invoicePrefix" ||
        field === "paymentTermsDays"
      ) {
        errors[field] ??= issue.message;
      }
    }

    return { errors };
  }

  const supabase = await createSupabaseServerClient();
  const auditClient = createSupabaseAdminClient();
  const oldSettings = await getWorkspaceSettings(supabase);
  const { error } = await supabase
    .from("workspace_settings")
    .upsert(toWorkspaceSettingRows(parsed.data, profile.id), {
      onConflict: "key",
    });

  if (error) {
    throw error;
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: profile.id,
      action: "workspace.settings_updated",
      entity_type: "workspace_settings",
      old_data: oldSettings,
      new_data: parsed.data,
    },
    auditClient
  );

  return { message: "Workspace settings saved." };
}
