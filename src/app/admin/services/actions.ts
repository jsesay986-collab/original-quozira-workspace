"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/auth/audit";
import { requireAdminProfile } from "@/lib/auth/guards";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import {
  serviceSchema,
  type ServiceField,
  type ServiceFormValues,
} from "@/lib/admin/services";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ServiceActionState = {
  errors?: Partial<Record<ServiceField, string>>;
  message?: string;
  success?: boolean;
};

const serviceIdSchema = z.uuid();

function parseServiceForm(formData: FormData) {
  return serviceSchema.safeParse({
    name: formData.get("name"),
    category: formData.get("category"),
    description: formData.get("description"),
    hourlyRateUsd: formData.get("hourlyRateUsd"),
    active: formData.get("active") === "on",
  });
}

function getServiceErrors(
  issues: z.ZodIssue[]
): NonNullable<ServiceActionState["errors"]> {
  const errors: NonNullable<ServiceActionState["errors"]> = {};

  for (const issue of issues) {
    const field = issue.path[0];
    if (
      field === "name" ||
      field === "category" ||
      field === "description" ||
      field === "hourlyRateUsd" ||
      field === "active"
    ) {
      errors[field] ??= issue.message;
    }
  }

  return errors;
}

function serviceInsert(values: ServiceFormValues) {
  return {
    name: values.name,
    category: values.category,
    description: values.description,
    hourly_rate_usd: values.hourlyRateUsd,
    active: values.active,
  };
}

export async function createService(
  _previousState: ServiceActionState,
  formData: FormData
): Promise<ServiceActionState> {
  if (!isPhase4Enabled()) {
    return { message: "Phase 4 is not enabled in this environment." };
  }

  const actor = await requireAdminProfile();
  const parsed = parseServiceForm(formData);

  if (!parsed.success) {
    return { errors: getServiceErrors(parsed.error.issues) };
  }

  const supabase = await createSupabaseServerClient();
  const { data: service, error } = await supabase
    .from("services")
    .insert(serviceInsert(parsed.data))
    .select("id, name, category, description, active")
    .single();

  if (error) {
    throw error;
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "service.created",
      entity_type: "service",
      entity_id: service.id,
      new_data: {
        ...service,
        hourly_rate_usd: parsed.data.hourlyRateUsd,
      },
    },
    createSupabaseAdminClient()
  );

  revalidatePath("/admin/services");
  return { message: "Service created.", success: true };
}

export async function updateService(
  _previousState: ServiceActionState,
  formData: FormData
): Promise<ServiceActionState> {
  if (!isPhase4Enabled()) {
    return { message: "Phase 4 is not enabled in this environment." };
  }

  const actor = await requireAdminProfile();
  const serviceId = serviceIdSchema.safeParse(formData.get("serviceId"));

  if (!serviceId.success) {
    return { message: "This service link is invalid. Reload and retry." };
  }

  const parsed = parseServiceForm(formData);
  if (!parsed.success) {
    return { errors: getServiceErrors(parsed.error.issues) };
  }

  const supabase = await createSupabaseServerClient();
  const [existingService, rateCards] = await Promise.all([
    supabase
      .from("services")
      .select("id, name, category, description, active")
      .eq("id", serviceId.data)
      .maybeSingle(),
    supabase.rpc("admin_service_rate_cards"),
  ]);

  if (existingService.error) {
    throw existingService.error;
  }
  if (rateCards.error) {
    throw rateCards.error;
  }

  if (!existingService.data) {
    return { message: "This service is no longer available." };
  }

  const previousRate = rateCards.data.find(
    (rateCard) => rateCard.id === serviceId.data
  );
  if (!previousRate) {
    throw new Error("The existing service rate could not be loaded.");
  }

  const { data: service, error: updateError } = await supabase
    .from("services")
    .update(serviceInsert(parsed.data))
    .eq("id", serviceId.data)
    .select("id, name, category, description, active")
    .maybeSingle();

  if (updateError) {
    throw updateError;
  }
  if (!service) {
    return { message: "This service could not be updated. Reload and retry." };
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "service.updated",
      entity_type: "service",
      entity_id: service.id,
      old_data: {
        ...existingService.data,
        hourly_rate_usd: previousRate.hourly_rate_usd,
      },
      new_data: {
        ...service,
        hourly_rate_usd: parsed.data.hourlyRateUsd,
      },
    },
    createSupabaseAdminClient()
  );

  revalidatePath("/admin/services");
  return { message: "Service saved.", success: true };
}
