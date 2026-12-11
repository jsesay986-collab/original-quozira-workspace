"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/auth/audit";
import { requireAdminProfile } from "@/lib/auth/guards";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import {
  createSubscriptionSchema,
  type SubscriptionFormField,
  updateSubscriptionSchema,
} from "@/lib/admin/subscriptions";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type SubscriptionActionState = {
  errors?: Partial<Record<SubscriptionFormField, string>>;
  message?: string;
  success?: boolean;
};

function getEndDate(formData: FormData) {
  const value = formData.get("endDate");
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function getValidationErrors(
  issues: z.ZodIssue[]
): NonNullable<SubscriptionActionState["errors"]> {
  const errors: NonNullable<SubscriptionActionState["errors"]> = {};

  for (const issue of issues) {
    const field = issue.path[0];
    if (
      field === "clientId" ||
      field === "serviceId" ||
      field === "hoursPerMonth" ||
      field === "hourlyRateUsd" ||
      field === "startDate" ||
      field === "endDate" ||
      field === "status"
    ) {
      errors[field] ??= issue.message;
    }
  }

  return errors;
}

export async function createSubscription(
  _previousState: SubscriptionActionState,
  formData: FormData
): Promise<SubscriptionActionState> {
  if (!isPhase4Enabled()) {
    return { message: "Phase 4 is not enabled in this environment." };
  }

  const actor = await requireAdminProfile();
  const parsed = createSubscriptionSchema.safeParse({
    clientId: formData.get("clientId"),
    serviceId: formData.get("serviceId"),
    hoursPerMonth: formData.get("hoursPerMonth"),
    startDate: formData.get("startDate"),
    endDate: getEndDate(formData),
  });

  if (!parsed.success) {
    return { errors: getValidationErrors(parsed.error.issues) };
  }

  const supabase = await createSupabaseServerClient();
  const [clientDetails, serviceRateCards] = await Promise.all([
    supabase
      .from("client_staff_details")
      .select("client_id, status")
      .eq("client_id", parsed.data.clientId)
      .maybeSingle(),
    supabase.rpc("admin_service_rate_cards"),
  ]);

  if (clientDetails.error) {
    throw clientDetails.error;
  }
  if (serviceRateCards.error) {
    throw serviceRateCards.error;
  }

  if (!clientDetails.data || clientDetails.data.status !== "active") {
    return {
      message:
        "Subscriptions can only be added for an active client company. No changes were made.",
    };
  }

  const service = serviceRateCards.data.find(
    (rateCard) => rateCard.id === parsed.data.serviceId
  );
  if (!service || !service.active) {
    return {
      message:
        "Choose an active service from the catalogue. No subscription was created.",
    };
  }
  if (service.hourly_rate_usd <= 0) {
    return {
      message:
        "This service has no approved non-zero rate. Update its catalogue rate before creating a subscription.",
    };
  }

  const { data: subscription, error: createError } = await supabase
    .from("client_subscriptions")
    .insert({
      client_id: parsed.data.clientId,
      service_id: parsed.data.serviceId,
      hours_per_month: parsed.data.hoursPerMonth,
      hourly_rate_usd: service.hourly_rate_usd,
      start_date: parsed.data.startDate,
      end_date: parsed.data.endDate,
    })
    .select(
      "id, client_id, service_id, hours_per_month, start_date, end_date, status"
    )
    .single();

  if (createError) {
    throw createError;
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "subscription.created",
      entity_type: "client_subscription",
      entity_id: subscription.id,
      new_data: {
        ...subscription,
        hourly_rate_usd: service.hourly_rate_usd,
      },
    },
    createSupabaseAdminClient()
  );

  revalidatePath("/admin/subscriptions");
  return {
    message:
      "Subscription added using the current approved service rate. This records an estimate; it does not create an invoice or charge.",
    success: true,
  };
}

export async function updateSubscription(
  _previousState: SubscriptionActionState,
  formData: FormData
): Promise<SubscriptionActionState> {
  if (!isPhase4Enabled()) {
    return { message: "Phase 4 is not enabled in this environment." };
  }

  const actor = await requireAdminProfile();
  const parsed = updateSubscriptionSchema.safeParse({
    subscriptionId: formData.get("subscriptionId"),
    hoursPerMonth: formData.get("hoursPerMonth"),
    hourlyRateUsd: formData.get("hourlyRateUsd"),
    startDate: formData.get("startDate"),
    endDate: getEndDate(formData),
    status: formData.get("status"),
  });

  if (!parsed.success) {
    return { errors: getValidationErrors(parsed.error.issues) };
  }

  const supabase = await createSupabaseServerClient();
  const [existingResult, rateCardsResult] = await Promise.all([
    supabase
      .from("client_subscriptions")
      .select(
        "id, client_id, service_id, hours_per_month, start_date, end_date, status"
      )
      .eq("id", parsed.data.subscriptionId)
      .maybeSingle(),
    supabase.rpc("admin_subscription_rate_cards"),
  ]);

  if (existingResult.error) {
    throw existingResult.error;
  }
  if (rateCardsResult.error) {
    throw rateCardsResult.error;
  }
  if (!existingResult.data) {
    return { message: "This subscription is no longer available." };
  }

  const previousRate = rateCardsResult.data.find(
    (rateCard) => rateCard.id === parsed.data.subscriptionId
  );
  if (!previousRate) {
    throw new Error("The subscription rate snapshot could not be loaded.");
  }

  const { data: subscription, error: updateError } = await supabase
    .from("client_subscriptions")
    .update({
      hours_per_month: parsed.data.hoursPerMonth,
      hourly_rate_usd: parsed.data.hourlyRateUsd,
      start_date: parsed.data.startDate,
      end_date: parsed.data.endDate,
      status: parsed.data.status,
    })
    .eq("id", parsed.data.subscriptionId)
    .select(
      "id, client_id, service_id, hours_per_month, start_date, end_date, status"
    )
    .maybeSingle();

  if (updateError) {
    throw updateError;
  }
  if (!subscription) {
    return { message: "This subscription could not be updated. Reload and retry." };
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "subscription.updated",
      entity_type: "client_subscription",
      entity_id: subscription.id,
      old_data: {
        ...existingResult.data,
        hourly_rate_usd: previousRate.hourly_rate_usd,
      },
      new_data: {
        ...subscription,
        hourly_rate_usd: parsed.data.hourlyRateUsd,
      },
    },
    createSupabaseAdminClient()
  );

  revalidatePath("/admin/subscriptions");
  return {
    message:
      "Subscription saved. This records an estimate; it does not create an invoice or charge.",
    success: true,
  };
}
