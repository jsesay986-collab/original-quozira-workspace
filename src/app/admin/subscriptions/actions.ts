"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/auth/audit";
import { requireAdminProfile } from "@/lib/auth/guards";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import { isStaffWorkTrackingEnabled } from "@/lib/staff-work-tracking/availability";
import { requireFinanceAccess } from "@/lib/finance/access";
import {
  createServicePackageSchema,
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
      field === "hours" ||
      field === "hoursPerMonth" ||
      field === "billingCycle" ||
      field === "agentId" ||
      field === "dueDate" ||
      field === "numberPrefix" ||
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

export async function createServicePackage(
  _previousState: SubscriptionActionState,
  formData: FormData
): Promise<SubscriptionActionState> {
  if (!isPhase4Enabled() || !isStaffWorkTrackingEnabled()) {
    return { message: "Service package invoicing is not enabled in this environment." };
  }

  const actor = await requireAdminProfile();
  const parsed = createServicePackageSchema.safeParse({
    clientId: formData.get("clientId"),
    serviceId: formData.get("serviceId"),
    hours: formData.get("hours"),
    billingCycle: formData.get("billingCycle"),
    agentId: formData.get("agentId"),
    startDate: formData.get("startDate"),
    endDate: getEndDate(formData),
    dueDate: formData.get("dueDate"),
    numberPrefix:
      typeof formData.get("numberPrefix") === "string" &&
      String(formData.get("numberPrefix")).trim() !== ""
        ? String(formData.get("numberPrefix"))
        : null,
  });

  if (!parsed.success) {
    return { errors: getValidationErrors(parsed.error.issues) };
  }

  const { profile, supabase } = await requireFinanceAccess("full");
  if (profile.id !== actor.id) {
    throw new Error("The authenticated administrator changed during package creation.");
  }

  const { data, error } = await supabase.rpc(
    "create_client_service_package_invoice",
    {
      target_client_id: parsed.data.clientId,
      target_service_id: parsed.data.serviceId,
      target_hours: parsed.data.hours,
      target_billing_cycle: parsed.data.billingCycle,
      target_start_date: parsed.data.startDate,
      target_end_date: parsed.data.endDate,
      target_due_date: parsed.data.dueDate,
      target_agent_id: parsed.data.agentId,
      target_number_prefix: parsed.data.numberPrefix,
    }
  );

  if (error) {
    return { message: error.message };
  }
  const createdPackage = data?.[0];
  if (!createdPackage) {
    throw new Error("The package invoice was not returned after successful creation.");
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: profile.id,
      action: "subscription.service_package_created_and_invoiced",
      entity_type: "client_subscription",
      entity_id: createdPackage.subscription_id,
      new_data: {
        client_id: parsed.data.clientId,
        service_id: parsed.data.serviceId,
        hours: parsed.data.hours,
        billing_cycle: parsed.data.billingCycle,
        assigned_agent_id: parsed.data.agentId,
        invoice_id: createdPackage.invoice_id,
        invoice_number: createdPackage.invoice_number,
      },
    },
    createSupabaseAdminClient()
  );

  revalidatePath("/admin/subscriptions");
  revalidatePath("/finance/invoices");
  revalidatePath("/portal/invoices");
  revalidatePath("/portal/services");
  return {
    message: `Invoice ${createdPackage.invoice_number} was sent to the client portal. Service hours unlock after Finance approves full payment.`,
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
  const existingSubscriptionQuery = isStaffWorkTrackingEnabled()
    ? supabase
        .from("client_subscriptions")
        .select(
          "id, client_id, service_id, hours_per_month, start_date, end_date, status, activation_invoice_id"
        )
        .eq("id", parsed.data.subscriptionId)
        .maybeSingle()
    : supabase
        .from("client_subscriptions")
        .select(
          "id, client_id, service_id, hours_per_month, start_date, end_date, status"
        )
        .eq("id", parsed.data.subscriptionId)
        .maybeSingle();
  const [existingResult, rateCardsResult] = await Promise.all([
    existingSubscriptionQuery,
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

  const linkedInvoiceId =
    "activation_invoice_id" in existingResult.data
      ? existingResult.data.activation_invoice_id
      : null;
  if (
    linkedInvoiceId &&
    (Number(existingResult.data.hours_per_month) !== parsed.data.hoursPerMonth ||
      Number(previousRate.hourly_rate_usd) !== parsed.data.hourlyRateUsd ||
      existingResult.data.start_date !== parsed.data.startDate ||
      existingResult.data.end_date !== parsed.data.endDate)
  ) {
    return {
      message:
        "Invoice-linked package terms cannot be edited. Create an additional package for more hours.",
    };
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
