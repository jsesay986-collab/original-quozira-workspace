"use client";

import { useActionState } from "react";
import { FormFeedback } from "@/components/form-feedback";
import {
  crmActivityTypes,
  crmActivityTypeLabels,
  crmBillingCycles,
  crmBillingCycleLabels,
  crmContractStatuses,
  crmContractStatusLabels,
  crmLeadSources,
  crmLeadSourceLabels,
  crmLeadStatuses,
  crmLeadStatusLabels,
  crmOpportunityStages,
  crmOpportunityStageLabels,
  type CrmActionState,
} from "@/lib/crm/crm";
import type {
  CrmActivityType,
  CrmBillingCycle,
  CrmContractStatus,
  CrmLeadStatus,
  CrmOpportunityStage,
} from "@/lib/supabase/database.types";
import {
  createActivityAction,
  createContractAction,
  createLeadAction,
  createOpportunityAction,
  updateContractStatusAction,
  updateLeadAction,
  updateOpportunityStageAction,
} from "./actions";

const initialState: CrmActionState = {};

const inputClass =
  "min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900";
const labelClass = "block text-sm font-medium text-zinc-800";
const buttonClass =
  "min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60";
const secondaryButtonClass =
  "min-h-11 rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60";

export type CrmOption = { id: string; label: string };

function Field({
  children,
  htmlFor,
  label,
}: {
  children: React.ReactNode;
  htmlFor: string;
  label: string;
}) {
  return (
    <div className="space-y-1.5">
      <label className={labelClass} htmlFor={htmlFor}>
        {label}
      </label>
      {children}
    </div>
  );
}

export function CreateLeadForm({
  staffOptions,
}: {
  staffOptions: CrmOption[];
}) {
  const [state, formAction, pending] = useActionState(
    createLeadAction,
    initialState
  );

  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2" aria-busy={pending}>
      <Field htmlFor="lead-company" label="Company name">
        <input className={inputClass} id="lead-company" name="companyName" required />
      </Field>
      <Field htmlFor="lead-contact" label="Contact name">
        <input className={inputClass} id="lead-contact" name="contactName" />
      </Field>
      <Field htmlFor="lead-email" label="Email">
        <input className={inputClass} id="lead-email" name="email" type="email" />
      </Field>
      <Field htmlFor="lead-phone" label="Phone">
        <input className={inputClass} id="lead-phone" name="phone" />
      </Field>
      <Field htmlFor="lead-website" label="Website">
        <input className={inputClass} id="lead-website" name="website" />
      </Field>
      <Field htmlFor="lead-country" label="Country">
        <input className={inputClass} id="lead-country" name="country" />
      </Field>
      <Field htmlFor="lead-source" label="Source">
        <select className={inputClass} id="lead-source" name="source" defaultValue="manual">
          {crmLeadSources.map((source) => (
            <option key={source} value={source}>
              {crmLeadSourceLabels[source]}
            </option>
          ))}
        </select>
      </Field>
      <Field htmlFor="lead-value" label="Estimated value (USD)">
        <input
          className={inputClass}
          id="lead-value"
          min="0"
          name="estimatedValueUsd"
          step="0.01"
          type="number"
        />
      </Field>
      {staffOptions.length > 0 && (
        <Field htmlFor="lead-assignee" label="Assign to">
          <select className={inputClass} id="lead-assignee" name="assignedTo" defaultValue="">
            <option value="">Unassigned</option>
            {staffOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field htmlFor="lead-notes" label="Notes">
        <textarea className={`${inputClass} min-h-24`} id="lead-notes" name="notes" />
      </Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button className={buttonClass} disabled={pending} type="submit">
          {pending ? "Saving..." : "Create lead"}
        </button>
        <FormFeedback message={state.message} success={state.success} />
      </div>
    </form>
  );
}

export function UpdateLeadForm({
  clients,
  lead,
  staffOptions,
}: {
  clients: CrmOption[];
  lead: {
    id: string;
    status: CrmLeadStatus;
    convertedClientId: string | null;
    lostReason: string | null;
    assignedTo: string | null;
    notes: string | null;
  };
  staffOptions: CrmOption[];
}) {
  const [state, formAction, pending] = useActionState(
    updateLeadAction,
    initialState
  );

  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2" aria-busy={pending}>
      <input name="leadId" type="hidden" value={lead.id} />
      <Field htmlFor="lead-status" label="Status">
        <select className={inputClass} id="lead-status" name="status" defaultValue={lead.status} required>
          {crmLeadStatuses.map((status) => (
            <option key={status} value={status}>
              {crmLeadStatusLabels[status]}
            </option>
          ))}
        </select>
      </Field>
      <Field htmlFor="lead-converted-client" label="Converted client company">
        <select
          className={inputClass}
          id="lead-converted-client"
          name="convertedClientId"
          defaultValue={lead.convertedClientId ?? ""}
        >
          <option value="">Not converted</option>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.label}
            </option>
          ))}
        </select>
      </Field>
      <Field htmlFor="lead-lost-reason" label="Lost reason">
        <input
          className={inputClass}
          defaultValue={lead.lostReason ?? ""}
          id="lead-lost-reason"
          name="lostReason"
        />
      </Field>
      {staffOptions.length > 0 && (
        <Field htmlFor="lead-assign-update" label="Assign to">
          <select
            className={inputClass}
            defaultValue={lead.assignedTo ?? ""}
            id="lead-assign-update"
            name="assignedTo"
          >
            <option value="">Unassigned</option>
            {staffOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field htmlFor="lead-notes-update" label="Notes">
        <textarea
          className={`${inputClass} min-h-24 sm:col-span-2`}
          defaultValue={lead.notes ?? ""}
          id="lead-notes-update"
          name="notes"
        />
      </Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button className={buttonClass} disabled={pending} type="submit">
          {pending ? "Saving..." : "Save lead"}
        </button>
        <FormFeedback message={state.message} success={state.success} />
      </div>
    </form>
  );
}

export function CreateOpportunityForm({
  clients,
  leads,
  staffOptions,
}: {
  clients: CrmOption[];
  leads: CrmOption[];
  staffOptions: CrmOption[];
}) {
  const [state, formAction, pending] = useActionState(
    createOpportunityAction,
    initialState
  );

  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2" aria-busy={pending}>
      <Field htmlFor="opp-name" label="Opportunity name">
        <input className={inputClass} id="opp-name" name="name" required />
      </Field>
      <Field htmlFor="opp-stage" label="Stage">
        <select className={inputClass} id="opp-stage" name="stage" defaultValue="new">
          {crmOpportunityStages.map((stage) => (
            <option key={stage} value={stage}>
              {crmOpportunityStageLabels[stage]}
            </option>
          ))}
        </select>
      </Field>
      <Field htmlFor="opp-lead" label="Related lead">
        <select className={inputClass} id="opp-lead" name="leadId" defaultValue="">
          <option value="">None</option>
          {leads.map((lead) => (
            <option key={lead.id} value={lead.id}>
              {lead.label}
            </option>
          ))}
        </select>
      </Field>
      <Field htmlFor="opp-client" label="Existing client">
        <select className={inputClass} id="opp-client" name="clientId" defaultValue="">
          <option value="">None</option>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.label}
            </option>
          ))}
        </select>
      </Field>
      <Field htmlFor="opp-value" label="Expected value">
        <input
          className={inputClass}
          id="opp-value"
          min="0"
          name="expectedValue"
          step="0.01"
          type="number"
        />
      </Field>
      <Field htmlFor="opp-currency" label="Currency">
        <input className={inputClass} defaultValue="USD" id="opp-currency" maxLength={3} name="currency" />
      </Field>
      <Field htmlFor="opp-probability" label="Probability (%)">
        <input
          className={inputClass}
          id="opp-probability"
          max="100"
          min="0"
          name="probability"
          step="1"
          type="number"
        />
      </Field>
      <Field htmlFor="opp-close" label="Expected close date">
        <input className={inputClass} id="opp-close" name="expectedCloseDate" type="date" />
      </Field>
      {staffOptions.length > 0 && (
        <Field htmlFor="opp-assignee" label="Assign to">
          <select className={inputClass} id="opp-assignee" name="assignedTo" defaultValue="">
            <option value="">Unassigned</option>
            {staffOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field htmlFor="opp-next-action" label="Next action">
        <input className={inputClass} id="opp-next-action" name="nextAction" />
      </Field>
      <Field htmlFor="opp-follow-up" label="Follow-up date">
        <input className={inputClass} id="opp-follow-up" name="followUpDate" type="date" />
      </Field>
      <Field htmlFor="opp-lost-reason" label="Lost reason">
        <input className={inputClass} id="opp-lost-reason" name="lostReason" />
      </Field>
      <Field htmlFor="opp-notes" label="Notes">
        <textarea className={`${inputClass} min-h-24 sm:col-span-2`} id="opp-notes" name="notes" />
      </Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button className={buttonClass} disabled={pending} type="submit">
          {pending ? "Saving..." : "Create opportunity"}
        </button>
        <FormFeedback message={state.message} success={state.success} />
      </div>
    </form>
  );
}

export function UpdateOpportunityForm({
  opportunity,
}: {
  opportunity: {
    id: string;
    stage: CrmOpportunityStage;
    lostReason: string | null;
    nextAction: string | null;
    followUpDate: string | null;
    probability: number | null;
  };
}) {
  const [state, formAction, pending] = useActionState(
    updateOpportunityStageAction,
    initialState
  );

  return (
    <form
      action={formAction}
      aria-busy={pending}
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
    >
      <input name="opportunityId" type="hidden" value={opportunity.id} />
      <Field htmlFor={`opp-stage-${opportunity.id}`} label="Stage">
        <select
          className={inputClass}
          defaultValue={opportunity.stage}
          id={`opp-stage-${opportunity.id}`}
          name="stage"
          required
        >
          {crmOpportunityStages.map((stage) => (
            <option key={stage} value={stage}>
              {crmOpportunityStageLabels[stage]}
            </option>
          ))}
        </select>
      </Field>
      <Field htmlFor={`opp-prob-${opportunity.id}`} label="Probability (%)">
        <input
          className={inputClass}
          defaultValue={opportunity.probability ?? ""}
          id={`opp-prob-${opportunity.id}`}
          max="100"
          min="0"
          name="probability"
          step="1"
          type="number"
        />
      </Field>
      <Field htmlFor={`opp-follow-${opportunity.id}`} label="Follow-up date">
        <input
          className={inputClass}
          defaultValue={opportunity.followUpDate ?? ""}
          id={`opp-follow-${opportunity.id}`}
          name="followUpDate"
          type="date"
        />
      </Field>
      <Field htmlFor={`opp-next-${opportunity.id}`} label="Next action">
        <input
          className={inputClass}
          defaultValue={opportunity.nextAction ?? ""}
          id={`opp-next-${opportunity.id}`}
          name="nextAction"
        />
      </Field>
      <Field htmlFor={`opp-lost-${opportunity.id}`} label="Lost reason">
        <input
          className={inputClass}
          defaultValue={opportunity.lostReason ?? ""}
          id={`opp-lost-${opportunity.id}`}
          name="lostReason"
        />
      </Field>
      <div className="flex items-end gap-3 sm:col-span-2">
        <button className={secondaryButtonClass} disabled={pending} type="submit">
          {pending ? "Saving..." : "Update opportunity"}
        </button>
        <FormFeedback message={state.message} success={state.success} />
      </div>
    </form>
  );
}

export function ActivityForm({
  fixedLeadId,
  fixedOpportunityId,
  fixedClientId,
  leads,
  opportunities,
  clients,
}: {
  fixedLeadId?: string;
  fixedOpportunityId?: string;
  fixedClientId?: string;
  leads: CrmOption[];
  opportunities: CrmOption[];
  clients: CrmOption[];
}) {
  const [state, formAction, pending] = useActionState(
    createActivityAction,
    initialState
  );
  const hasFixedTarget = Boolean(fixedLeadId || fixedOpportunityId || fixedClientId);

  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2" aria-busy={pending}>
      {fixedLeadId && <input name="leadId" type="hidden" value={fixedLeadId} />}
      {fixedOpportunityId && (
        <input name="opportunityId" type="hidden" value={fixedOpportunityId} />
      )}
      {fixedClientId && <input name="clientId" type="hidden" value={fixedClientId} />}
      {!hasFixedTarget && (
        <>
          <Field htmlFor="activity-lead" label="Lead">
            <select className={inputClass} id="activity-lead" name="leadId" defaultValue="">
              <option value="">None</option>
              {leads.map((lead) => (
                <option key={lead.id} value={lead.id}>
                  {lead.label}
                </option>
              ))}
            </select>
          </Field>
          <Field htmlFor="activity-opportunity" label="Opportunity">
            <select className={inputClass} id="activity-opportunity" name="opportunityId" defaultValue="">
              <option value="">None</option>
              {opportunities.map((opportunity) => (
                <option key={opportunity.id} value={opportunity.id}>
                  {opportunity.label}
                </option>
              ))}
            </select>
          </Field>
          <Field htmlFor="activity-client" label="Client">
            <select className={inputClass} id="activity-client" name="clientId" defaultValue="">
              <option value="">None</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.label}
                </option>
              ))}
            </select>
          </Field>
        </>
      )}
      <Field htmlFor="activity-type" label="Type">
        <select className={inputClass} id="activity-type" name="activityType" defaultValue="note">
          {crmActivityTypes.map((type: CrmActivityType) => (
            <option key={type} value={type}>
              {crmActivityTypeLabels[type]}
            </option>
          ))}
        </select>
      </Field>
      <Field htmlFor="activity-subject" label="Subject">
        <input className={inputClass} id="activity-subject" name="subject" required />
      </Field>
      <Field htmlFor="activity-body" label="Details">
        <textarea className={`${inputClass} min-h-24 sm:col-span-2`} id="activity-body" name="body" />
      </Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button className={buttonClass} disabled={pending} type="submit">
          {pending ? "Saving..." : "Log activity"}
        </button>
        <FormFeedback message={state.message} success={state.success} />
      </div>
    </form>
  );
}

export function CreateContractForm({
  clients,
  leads,
  opportunities,
}: {
  clients: CrmOption[];
  leads: CrmOption[];
  opportunities: CrmOption[];
}) {
  const [state, formAction, pending] = useActionState(
    createContractAction,
    initialState
  );

  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2" aria-busy={pending}>
      <Field htmlFor="contract-title" label="Contract title">
        <input className={inputClass} id="contract-title" name="title" required />
      </Field>
      <Field htmlFor="contract-client" label="Client company">
        <select className={inputClass} id="contract-client" name="clientId" required defaultValue="">
          <option value="" disabled>
            Choose a client
          </option>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.label}
            </option>
          ))}
        </select>
      </Field>
      <Field htmlFor="contract-lead" label="Related lead">
        <select className={inputClass} id="contract-lead" name="leadId" defaultValue="">
          <option value="">None</option>
          {leads.map((lead) => (
            <option key={lead.id} value={lead.id}>
              {lead.label}
            </option>
          ))}
        </select>
      </Field>
      <Field htmlFor="contract-opportunity" label="Related opportunity">
        <select className={inputClass} id="contract-opportunity" name="opportunityId" defaultValue="">
          <option value="">None</option>
          {opportunities.map((opportunity) => (
            <option key={opportunity.id} value={opportunity.id}>
              {opportunity.label}
            </option>
          ))}
        </select>
      </Field>
      <Field htmlFor="contract-status" label="Status">
        <select className={inputClass} id="contract-status" name="status" defaultValue="draft">
          {crmContractStatuses.map((status: CrmContractStatus) => (
            <option key={status} value={status}>
              {crmContractStatusLabels[status]}
            </option>
          ))}
        </select>
      </Field>
      <Field htmlFor="contract-cycle" label="Billing cycle">
        <select className={inputClass} id="contract-cycle" name="billingCycle" defaultValue="">
          <option value="">Not set</option>
          {crmBillingCycles.map((cycle: CrmBillingCycle) => (
            <option key={cycle} value={cycle}>
              {crmBillingCycleLabels[cycle]}
            </option>
          ))}
        </select>
      </Field>
      <Field htmlFor="contract-start" label="Start date">
        <input className={inputClass} id="contract-start" name="startDate" type="date" />
      </Field>
      <Field htmlFor="contract-end" label="End date">
        <input className={inputClass} id="contract-end" name="endDate" type="date" />
      </Field>
      <Field htmlFor="contract-value" label="Contract value">
        <input
          className={inputClass}
          id="contract-value"
          min="0"
          name="contractValue"
          step="0.01"
          type="number"
        />
      </Field>
      <Field htmlFor="contract-currency" label="Currency">
        <input className={inputClass} defaultValue="USD" id="contract-currency" maxLength={3} name="currency" />
      </Field>
      <Field htmlFor="contract-renewal" label="Renewal date">
        <input className={inputClass} id="contract-renewal" name="renewalDate" type="date" />
      </Field>
      <Field htmlFor="contract-notice" label="Cancellation notice (days)">
        <input
          className={inputClass}
          id="contract-notice"
          max="365"
          min="0"
          name="cancellationNoticeDays"
          step="1"
          type="number"
        />
      </Field>
      <Field htmlFor="contract-notes" label="Notes">
        <textarea className={`${inputClass} min-h-24 sm:col-span-2`} id="contract-notes" name="notes" />
      </Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button className={buttonClass} disabled={pending} type="submit">
          {pending ? "Saving..." : "Create contract"}
        </button>
        <FormFeedback message={state.message} success={state.success} />
      </div>
    </form>
  );
}

export function UpdateContractStatusForm({
  contract,
}: {
  contract: { id: string; status: CrmContractStatus };
}) {
  const [state, formAction, pending] = useActionState(
    updateContractStatusAction,
    initialState
  );

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <input name="contractId" type="hidden" value={contract.id} />
      <div className="min-w-48 flex-1 space-y-1.5">
        <label className={labelClass} htmlFor={`contract-status-${contract.id}`}>
          Status
        </label>
        <select
          className={inputClass}
          defaultValue={contract.status}
          id={`contract-status-${contract.id}`}
          name="status"
          required
        >
          {crmContractStatuses.map((status) => (
            <option key={status} value={status}>
              {crmContractStatusLabels[status]}
            </option>
          ))}
        </select>
      </div>
      <button className={secondaryButtonClass} disabled={pending} type="submit">
        {pending ? "Saving..." : "Update status"}
      </button>
      <FormFeedback message={state.message} success={state.success} />
    </form>
  );
}
