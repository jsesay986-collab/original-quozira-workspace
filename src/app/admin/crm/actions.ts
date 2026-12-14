"use server";

import { revalidatePath } from "next/cache";
import { recordAuditEvent } from "@/lib/auth/audit";
import { requireRole, requireStaffProfile } from "@/lib/auth/guards";
import {
  createCrmActivitySchema,
  createCrmContractSchema,
  createCrmLeadSchema,
  createCrmOpportunitySchema,
  updateCrmContractStatusSchema,
  updateCrmLeadStatusSchema,
  updateCrmOpportunityStageSchema,
  type CrmActionState,
} from "@/lib/crm/crm";
import { isCrmEnabled } from "@/lib/crm/availability";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function revalidateCrm() {
  revalidatePath("/admin/crm");
  revalidatePath("/admin/crm/leads");
  revalidatePath("/admin/crm/opportunities");
  revalidatePath("/admin/crm/contracts");
}

export async function createLeadAction(
  _previousState: CrmActionState,
  formData: FormData
): Promise<CrmActionState> {
  if (!isCrmEnabled()) {
    return { message: "CRM is not enabled in this environment." };
  }

  const actor = await requireRole(["super_admin", "admin", "manager"]);
  const parsed = createCrmLeadSchema.safeParse({
    companyName: field(formData, "companyName"),
    contactName: field(formData, "contactName"),
    email: field(formData, "email"),
    phone: field(formData, "phone"),
    website: field(formData, "website"),
    country: field(formData, "country"),
    source: field(formData, "source") || "manual",
    estimatedValueUsd: field(formData, "estimatedValueUsd"),
    assignedTo: field(formData, "assignedTo"),
    notes: field(formData, "notes"),
  });

  if (!parsed.success) {
    return {
      message: parsed.error.issues[0]?.message ?? "The lead details are invalid.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("crm_leads")
    .insert({
      company_name: parsed.data.companyName,
      contact_name: parsed.data.contactName,
      email: parsed.data.email,
      phone: parsed.data.phone,
      website: parsed.data.website,
      country: parsed.data.country,
      source: parsed.data.source,
      estimated_value_usd: parsed.data.estimatedValueUsd,
      assigned_to: parsed.data.assignedTo,
      notes: parsed.data.notes,
      created_by: actor.id,
      updated_by: actor.id,
    })
    .select("id")
    .single();

  if (error) {
    return {
      message:
        error.code === "23505"
          ? "A lead with this company and email already exists."
          : "The lead could not be saved. Check the details and try again.",
    };
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "crm.lead.created",
      entity_type: "crm_lead",
      entity_id: data.id,
      new_data: { company_name: parsed.data.companyName },
    },
    createSupabaseAdminClient()
  );

  revalidateCrm();
  return { message: "Lead created.", success: true };
}

export async function updateLeadAction(
  _previousState: CrmActionState,
  formData: FormData
): Promise<CrmActionState> {
  if (!isCrmEnabled()) {
    return { message: "CRM is not enabled in this environment." };
  }

  const actor = await requireRole(["super_admin", "admin", "manager"]);
  const parsed = updateCrmLeadStatusSchema.safeParse({
    leadId: field(formData, "leadId"),
    status: field(formData, "status"),
    convertedClientId: field(formData, "convertedClientId"),
    lostReason: field(formData, "lostReason"),
    assignedTo: field(formData, "assignedTo"),
    notes: field(formData, "notes"),
  });

  if (!parsed.success) {
    return {
      message: parsed.error.issues[0]?.message ?? "The lead update is invalid.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: lookupError } = await supabase
    .from("crm_leads")
    .select("id, status")
    .eq("id", parsed.data.leadId)
    .maybeSingle();

  if (lookupError) throw lookupError;
  if (!existing) return { message: "This lead is unavailable." };

  const { error: updateError } = await supabase
    .from("crm_leads")
    .update({
      status: parsed.data.status,
      converted_client_id:
        parsed.data.status === "won" ? parsed.data.convertedClientId : null,
      lost_reason: parsed.data.status === "lost" ? parsed.data.lostReason : null,
      assigned_to: parsed.data.assignedTo,
      notes: parsed.data.notes,
      updated_by: actor.id,
    })
    .eq("id", existing.id);

  if (updateError) {
    return {
      message:
        "The lead could not be updated. Won leads need a linked client and lost leads need a reason.",
    };
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "crm.lead.updated",
      entity_type: "crm_lead",
      entity_id: existing.id,
      old_data: { status: existing.status },
      new_data: { status: parsed.data.status },
    },
    createSupabaseAdminClient()
  );

  revalidatePath(`/admin/crm/leads/${existing.id}`);
  revalidateCrm();
  return { message: "Lead updated.", success: true };
}

export async function createOpportunityAction(
  _previousState: CrmActionState,
  formData: FormData
): Promise<CrmActionState> {
  if (!isCrmEnabled()) {
    return { message: "CRM is not enabled in this environment." };
  }

  const actor = await requireRole(["super_admin", "admin", "manager"]);
  const parsed = createCrmOpportunitySchema.safeParse({
    name: field(formData, "name"),
    leadId: field(formData, "leadId"),
    clientId: field(formData, "clientId"),
    stage: field(formData, "stage") || "new",
    expectedValue: field(formData, "expectedValue"),
    currency: (field(formData, "currency") || "USD").toUpperCase(),
    probability: field(formData, "probability"),
    expectedCloseDate: field(formData, "expectedCloseDate"),
    assignedTo: field(formData, "assignedTo"),
    nextAction: field(formData, "nextAction"),
    followUpDate: field(formData, "followUpDate"),
    lostReason: field(formData, "lostReason"),
    notes: field(formData, "notes"),
  });

  if (!parsed.success) {
    return {
      message:
        parsed.error.issues[0]?.message ?? "The opportunity details are invalid.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("crm_opportunities")
    .insert({
      name: parsed.data.name,
      lead_id: parsed.data.leadId,
      client_id: parsed.data.clientId,
      stage: parsed.data.stage,
      expected_value: parsed.data.expectedValue,
      currency: parsed.data.currency,
      probability: parsed.data.probability,
      expected_close_date: parsed.data.expectedCloseDate,
      assigned_to: parsed.data.assignedTo,
      next_action: parsed.data.nextAction,
      follow_up_date: parsed.data.followUpDate,
      lost_reason: parsed.data.stage === "lost" ? parsed.data.lostReason : null,
      notes: parsed.data.notes,
      created_by: actor.id,
      updated_by: actor.id,
    })
    .select("id")
    .single();

  if (error) {
    return {
      message:
        "The opportunity could not be saved. Check the details and try again.",
    };
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "crm.opportunity.created",
      entity_type: "crm_opportunity",
      entity_id: data.id,
      new_data: { name: parsed.data.name, stage: parsed.data.stage },
    },
    createSupabaseAdminClient()
  );

  revalidateCrm();
  return { message: "Opportunity created.", success: true };
}

export async function updateOpportunityStageAction(
  _previousState: CrmActionState,
  formData: FormData
): Promise<CrmActionState> {
  if (!isCrmEnabled()) {
    return { message: "CRM is not enabled in this environment." };
  }

  const actor = await requireRole(["super_admin", "admin", "manager"]);
  const parsed = updateCrmOpportunityStageSchema.safeParse({
    opportunityId: field(formData, "opportunityId"),
    stage: field(formData, "stage"),
    lostReason: field(formData, "lostReason"),
    nextAction: field(formData, "nextAction"),
    followUpDate: field(formData, "followUpDate"),
    probability: field(formData, "probability"),
  });

  if (!parsed.success) {
    return {
      message:
        parsed.error.issues[0]?.message ?? "The opportunity update is invalid.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: lookupError } = await supabase
    .from("crm_opportunities")
    .select("id, stage")
    .eq("id", parsed.data.opportunityId)
    .maybeSingle();

  if (lookupError) throw lookupError;
  if (!existing) return { message: "This opportunity is unavailable." };

  const { error: updateError } = await supabase
    .from("crm_opportunities")
    .update({
      stage: parsed.data.stage,
      lost_reason: parsed.data.stage === "lost" ? parsed.data.lostReason : null,
      next_action: parsed.data.nextAction,
      follow_up_date: parsed.data.followUpDate,
      probability: parsed.data.probability,
      updated_by: actor.id,
    })
    .eq("id", existing.id);

  if (updateError) {
    return {
      message:
        "The opportunity could not be updated. Lost opportunities need a reason.",
    };
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "crm.opportunity.updated",
      entity_type: "crm_opportunity",
      entity_id: existing.id,
      old_data: { stage: existing.stage },
      new_data: { stage: parsed.data.stage },
    },
    createSupabaseAdminClient()
  );

  revalidateCrm();
  return { message: "Opportunity updated.", success: true };
}

export async function createActivityAction(
  _previousState: CrmActionState,
  formData: FormData
): Promise<CrmActionState> {
  if (!isCrmEnabled()) {
    return { message: "CRM is not enabled in this environment." };
  }

  const actor = await requireStaffProfile();
  const parsed = createCrmActivitySchema.safeParse({
    leadId: field(formData, "leadId"),
    opportunityId: field(formData, "opportunityId"),
    clientId: field(formData, "clientId"),
    activityType: field(formData, "activityType") || "note",
    subject: field(formData, "subject"),
    body: field(formData, "body"),
  });

  if (!parsed.success) {
    return {
      message:
        parsed.error.issues[0]?.message ?? "The activity details are invalid.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("crm_activities").insert({
    lead_id: parsed.data.leadId,
    opportunity_id: parsed.data.opportunityId,
    client_id: parsed.data.clientId,
    activity_type: parsed.data.activityType,
    subject: parsed.data.subject,
    body: parsed.data.body,
    created_by: actor.id,
  });

  if (error) {
    return { message: "The activity could not be saved." };
  }

  revalidateCrm();
  if (parsed.data.leadId) {
    revalidatePath(`/admin/crm/leads/${parsed.data.leadId}`);
  }
  return { message: "Activity logged.", success: true };
}

export async function createContractAction(
  _previousState: CrmActionState,
  formData: FormData
): Promise<CrmActionState> {
  if (!isCrmEnabled()) {
    return { message: "CRM is not enabled in this environment." };
  }

  const actor = await requireRole(["super_admin", "admin", "manager"]);
  const parsed = createCrmContractSchema.safeParse({
    title: field(formData, "title"),
    clientId: field(formData, "clientId"),
    leadId: field(formData, "leadId"),
    opportunityId: field(formData, "opportunityId"),
    status: field(formData, "status") || "draft",
    startDate: field(formData, "startDate"),
    endDate: field(formData, "endDate"),
    contractValue: field(formData, "contractValue"),
    currency: (field(formData, "currency") || "USD").toUpperCase(),
    billingCycle: field(formData, "billingCycle"),
    renewalDate: field(formData, "renewalDate"),
    cancellationNoticeDays: field(formData, "cancellationNoticeDays"),
    notes: field(formData, "notes"),
  });

  if (!parsed.success) {
    return {
      message:
        parsed.error.issues[0]?.message ?? "The contract details are invalid.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: contractNumber, error: numberError } = await supabase.rpc(
    "next_contract_number"
  );

  if (numberError || !contractNumber) {
    return { message: "The contract number could not be generated." };
  }

  const { data, error } = await supabase
    .from("crm_contracts")
    .insert({
      contract_number: contractNumber,
      title: parsed.data.title,
      client_id: parsed.data.clientId,
      lead_id: parsed.data.leadId,
      opportunity_id: parsed.data.opportunityId,
      status: parsed.data.status,
      start_date: parsed.data.startDate,
      end_date: parsed.data.endDate,
      contract_value: parsed.data.contractValue,
      currency: parsed.data.currency,
      billing_cycle: parsed.data.billingCycle,
      renewal_date: parsed.data.renewalDate,
      cancellation_notice_days: parsed.data.cancellationNoticeDays,
      notes: parsed.data.notes,
      created_by: actor.id,
      updated_by: actor.id,
    })
    .select("id")
    .single();

  if (error) {
    return {
      message: "The contract could not be saved. Check the details and try again.",
    };
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "crm.contract.created",
      entity_type: "crm_contract",
      entity_id: data.id,
      new_data: {
        contract_number: contractNumber,
        title: parsed.data.title,
        status: parsed.data.status,
      },
    },
    createSupabaseAdminClient()
  );

  revalidateCrm();
  return { message: `Contract ${contractNumber} created.`, success: true };
}

export async function updateContractStatusAction(
  _previousState: CrmActionState,
  formData: FormData
): Promise<CrmActionState> {
  if (!isCrmEnabled()) {
    return { message: "CRM is not enabled in this environment." };
  }

  const actor = await requireRole(["super_admin", "admin", "manager"]);
  const parsed = updateCrmContractStatusSchema.safeParse({
    contractId: field(formData, "contractId"),
    status: field(formData, "status"),
  });

  if (!parsed.success) {
    return { message: "The contract status selection is invalid." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: lookupError } = await supabase
    .from("crm_contracts")
    .select("id, status")
    .eq("id", parsed.data.contractId)
    .maybeSingle();

  if (lookupError) throw lookupError;
  if (!existing) return { message: "This contract is unavailable." };
  if (existing.status === parsed.data.status) {
    return { message: "The contract status is unchanged.", success: true };
  }

  const { error: updateError } = await supabase
    .from("crm_contracts")
    .update({ status: parsed.data.status, updated_by: actor.id })
    .eq("id", existing.id);

  if (updateError) {
    return { message: "The contract status could not be updated." };
  }

  await recordAuditEvent(
    supabase,
    {
      actor_id: actor.id,
      action: "crm.contract.status_updated",
      entity_type: "crm_contract",
      entity_id: existing.id,
      old_data: { status: existing.status },
      new_data: { status: parsed.data.status },
    },
    createSupabaseAdminClient()
  );

  revalidateCrm();
  return { message: "Contract status updated.", success: true };
}
