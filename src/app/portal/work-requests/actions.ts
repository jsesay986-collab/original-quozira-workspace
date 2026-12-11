"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/auth/audit";
import { requireClientProfile } from "@/lib/auth/guards";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import {
  createWorkRequestSchema,
  workRequestFormValue,
  type WorkRequestFormField,
} from "@/lib/admin/work-requests";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type WorkRequestActionState = {
  errors?: Partial<Record<WorkRequestFormField, string>>;
  message?: string;
  success?: boolean;
};

function getValidationErrors(
  issues: z.ZodIssue[]
): NonNullable<WorkRequestActionState["errors"]> {
  const errors: NonNullable<WorkRequestActionState["errors"]> = {};

  for (const issue of issues) {
    const field = issue.path[0];
    if (
      field === "title" ||
      field === "description" ||
      field === "serviceId" ||
      field === "priority"
    ) {
      errors[field] ??= issue.message;
    }
  }

  return errors;
}

export async function createWorkRequest(
  _previousState: WorkRequestActionState,
  formData: FormData
): Promise<WorkRequestActionState> {
  if (!isPhase4Enabled()) {
    return { message: "Phase 4 is not enabled in this environment." };
  }

  const profile = await requireClientProfile();
  const parsed = createWorkRequestSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description"),
    serviceId: workRequestFormValue.nullableUuid(formData.get("serviceId")),
    priority: formData.get("priority"),
  });

  if (!parsed.success) {
    return { errors: getValidationErrors(parsed.error.issues) };
  }

  const supabase = await createSupabaseServerClient();
  const { data: membership, error: membershipError } = await supabase
    .from("client_users")
    .select("client_id")
    .eq("user_id", profile.id)
    .maybeSingle();

  if (membershipError) throw membershipError;
  if (!membership) {
    return { message: "Your company link is unavailable. No request was sent." };
  }

  if (parsed.data.serviceId) {
    const { data: service, error: serviceError } = await supabase
      .from("services")
      .select("id, active")
      .eq("id", parsed.data.serviceId)
      .maybeSingle();

    if (serviceError) throw serviceError;
    if (!service || !service.active) {
      return {
        message:
          "Choose an available service or leave the service field blank. No request was sent.",
      };
    }
  }

  const { data: request, error: createError } = await supabase
    .from("work_requests")
    .insert({
      client_id: membership.client_id,
      submitted_by: profile.id,
      title: parsed.data.title,
      description: parsed.data.description,
      service_id: parsed.data.serviceId,
      priority: parsed.data.priority,
      status: "new",
    })
    .select("id, client_id, service_id, priority, status")
    .single();

  if (createError) throw createError;

  await recordAuditEvent(
    supabase,
    {
      actor_id: profile.id,
      action: "work_request.created",
      entity_type: "work_request",
      entity_id: request.id,
      new_data: {
        client_id: request.client_id,
        service_id: request.service_id,
        priority: request.priority,
        status: request.status,
      },
    },
    createSupabaseAdminClient()
  );

  revalidatePath("/portal/work-requests");
  revalidatePath("/portal");
  return { message: "Your work request was submitted.", success: true };
}
