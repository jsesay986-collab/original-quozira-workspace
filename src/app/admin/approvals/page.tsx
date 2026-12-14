import { io } from "next/cache";
import { notFound } from "next/navigation";
import {
  cancelApprovalRequest,
  createApprovalRequest,
  createApprovalRule,
  decideApprovalRequest,
  updateApprovalRule,
} from "@/app/admin/approvals/actions";
import { requireStaffProfile } from "@/lib/auth/guards";
import { isApprovalsEnabled } from "@/lib/approvals/availability";
import {
  approvalStatusLabels,
  canManageApprovals,
} from "@/lib/approvals/engine";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ApprovalRequestStatus } from "@/lib/supabase/database.types";

type ApprovalsPageProps = PageProps<"/admin/approvals">;

export default async function ApprovalsPage({
  searchParams,
}: ApprovalsPageProps) {
  const params = await searchParams;
  if (!isApprovalsEnabled()) notFound();

  const profile = await requireStaffProfile();
  const manager = canManageApprovals(profile.role);
  const isAdmin = profile.role === "super_admin" || profile.role === "admin";
  const supabase = await createSupabaseServerClient();

  const [requestsResult, rulesResult] = await Promise.all([
    supabase
      .from("approval_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("approval_rules").select("*").order("priority"),
  ]);

  if (requestsResult.error) throw requestsResult.error;
  if (rulesResult.error) throw rulesResult.error;

  const requests = requestsResult.data;
  const requesterIds = [...new Set(requests.map((r) => r.requested_by))];
  const deciderIds = [
    ...new Set(
      requests.map((r) => r.decided_by).filter((id): id is string => !!id)
    ),
  ];
  const profileIds = [...new Set([...requesterIds, ...deciderIds])];
  const namesById = new Map<string, string>();

  if (profileIds.length > 0) {
    const { data: profiles, error } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("id", profileIds);
    if (error) throw error;
    for (const p of profiles ?? []) {
      namesById.set(p.id, p.full_name?.trim() || p.email);
    }
  }

  const pendingForReview = manager
    ? requests.filter((r) => r.status === "pending" && r.requested_by !== profile.id)
    : [];
  const visibleRequests = manager
    ? requests
    : requests.filter((r) => r.requested_by === profile.id);
  const rules = rulesResult.data;

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Governance
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Approvals</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
          Raise approval requests for anything that needs sign-off. Managers
          and admins decide pending requests; admins configure which rules
          route each request type.
        </p>
      </header>

      {params.message && (
        <p
          className={
            params.kind === "error"
              ? "rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
              : "rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
          }
          role={params.kind === "error" ? "alert" : "status"}
        >
          {params.message}
        </p>
      )}

      <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold">New approval request</h2>
        <form action={createApprovalRequest} className="mt-4 grid gap-4 md:grid-cols-3">
          <label className="space-y-2 text-sm font-medium">
            Entity type
            <input
              className="w-full rounded-lg border border-zinc-300 px-3 py-2"
              maxLength={60}
              name="entity_type"
              placeholder="e.g. expense, contract, purchase"
              required
            />
          </label>
          <label className="space-y-2 text-sm font-medium">
            Entity ID (UUID)
            <input
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-xs"
              maxLength={60}
              name="entity_id"
              placeholder="00000000-0000-0000-0000-000000000000"
              required
            />
          </label>
          <label className="space-y-2 text-sm font-medium">
            Title
            <input
              className="w-full rounded-lg border border-zinc-300 px-3 py-2"
              maxLength={300}
              name="title"
              required
            />
          </label>
          <label className="space-y-2 text-sm font-medium">
            Amount (optional)
            <input
              className="w-full rounded-lg border border-zinc-300 px-3 py-2"
              maxLength={20}
              name="amount"
              step="0.01"
              type="number"
            />
          </label>
          <label className="space-y-2 text-sm font-medium">
            Currency
            <input
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 uppercase"
              defaultValue="USD"
              maxLength={3}
              name="currency"
              pattern="[A-Za-z]{3}"
              required
            />
          </label>
          <div className="flex items-end">
            <button className="min-h-11 w-full rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-700">
              Submit for approval
            </button>
          </div>
        </form>
        <p className="mt-3 text-xs text-zinc-500">
          Only one pending request can exist per entity. You cannot decide
          your own request.
        </p>
      </section>

      {pendingForReview.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold">
            Pending decisions ({pendingForReview.length})
          </h2>
          <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
                  <th className="px-4 py-3 font-medium">Request</th>
                  <th className="px-4 py-3 font-medium">Requested by</th>
                  <th className="px-4 py-3 text-right font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">Decision</th>
                </tr>
              </thead>
              <tbody>
                {pendingForReview.map((request) => (
                  <DecisionRow
                    key={request.id}
                    namesById={namesById}
                    request={request}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">
          {manager ? "All approval requests" : "My approval requests"}
        </h2>
        {visibleRequests.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600">
            No approval requests yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
                  {manager && (
                    <th className="px-4 py-3 font-medium">Requested by</th>
                  )}
                  <th className="px-4 py-3 font-medium">Title</th>
                  <th className="px-4 py-3 font-medium">Entity</th>
                  <th className="px-4 py-3 text-right font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Decided</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleRequests.map((request) => (
                  <RequestRow
                    key={request.id}
                    manager={manager}
                    namesById={namesById}
                    ownId={profile.id}
                    request={request}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Approval rules</h2>
        {rules.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600">
            No rules configured. Requests are still recorded but no routing
            rule applies.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Entity type</th>
                  <th className="px-4 py-3 text-right font-medium">Amount range</th>
                  <th className="px-4 py-3 font-medium">Approver</th>
                  <th className="px-4 py-3 text-right font-medium">Priority</th>
                  <th className="px-4 py-3 font-medium">Active</th>
                  {isAdmin && <th className="px-4 py-3 font-medium">Edit</th>}
                </tr>
              </thead>
              <tbody>
                {rules.map((rule) => (
                  <RuleRow isAdmin={isAdmin} key={rule.id} rule={rule} />
                ))}
              </tbody>
            </table>
          </div>
        )}
        {isAdmin && (
          <details className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
            <summary className="cursor-pointer text-sm font-medium underline">
              Add an approval rule
            </summary>
            <form action={createApprovalRule} className="mt-4 space-y-3">
              <RuleFields />
              <button className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-700">
                Create rule
              </button>
            </form>
          </details>
        )}
      </section>
    </div>
  );
}

function statusBadgeClass(status: ApprovalRequestStatus) {
  switch (status) {
    case "approved":
      return "bg-emerald-50 text-emerald-800";
    case "rejected":
      return "bg-red-50 text-red-800";
    case "pending":
      return "bg-amber-50 text-amber-800";
    default:
      return "bg-zinc-100 text-zinc-600";
  }
}

function StatusBadge({ status }: { status: ApprovalRequestStatus }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-1 text-xs font-medium ${statusBadgeClass(status)}`}
    >
      {approvalStatusLabels[status]}
    </span>
  );
}

function formatAmount(amount: number | null, currency: string) {
  if (amount === null) return "—";
  return `${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

async function DecisionRow({
  namesById,
  request,
}: {
  namesById: Map<string, string>;
  request: {
    id: string;
    title: string;
    entity_type: string;
    amount: number | null;
    currency: string;
    requested_by: string;
  };
}) {
  await io();
  return (
    <tr className="border-b border-zinc-100 align-top">
      <td className="px-4 py-3 font-medium">{request.title}</td>
      <td className="px-4 py-3">{namesById.get(request.requested_by) ?? "Staff"}</td>
      <td className="px-4 py-3 text-right tabular-nums">
        {formatAmount(request.amount, request.currency)}
      </td>
      <td className="px-4 py-3">
        <form
          action={decideApprovalRequest}
          className="flex flex-wrap items-center gap-2"
        >
          <input name="id" type="hidden" value={request.id} />
          <input
            className="w-36 rounded-lg border border-zinc-300 px-2 py-1.5 text-xs"
            maxLength={2000}
            name="decision_note"
            placeholder="Note (optional)"
          />
          <button
            className="min-h-9 rounded-lg bg-emerald-700 px-3 text-xs font-medium text-white hover:bg-emerald-600"
            name="decision"
            value="approved"
          >
            Approve
          </button>
          <button
            className="min-h-9 rounded-lg bg-red-700 px-3 text-xs font-medium text-white hover:bg-red-600"
            name="decision"
            value="rejected"
          >
            Reject
          </button>
        </form>
      </td>
    </tr>
  );
}

async function RequestRow({
  manager,
  namesById,
  ownId,
  request,
}: {
  manager: boolean;
  namesById: Map<string, string>;
  ownId: string;
  request: {
    id: string;
    title: string;
    entity_type: string;
    entity_id: string;
    amount: number | null;
    currency: string;
    requested_by: string;
    status: ApprovalRequestStatus;
    decided_by: string | null;
    decided_at: string | null;
    decision_note: string | null;
  };
}) {
  await io();
  const canCancel =
    request.status === "pending" &&
    (request.requested_by === ownId || manager);
  return (
    <tr className="border-b border-zinc-100 align-top">
      {manager && (
        <td className="px-4 py-3">
          {namesById.get(request.requested_by) ?? "Staff"}
        </td>
      )}
      <td className="px-4 py-3 font-medium">{request.title}</td>
      <td className="px-4 py-3">
        <p className="text-xs text-zinc-600">{request.entity_type}</p>
        <p className="font-mono text-[11px] text-zinc-400">
          {request.entity_id.slice(0, 8)}…
        </p>
      </td>
      <td className="px-4 py-3 text-right tabular-nums">
        {formatAmount(request.amount, request.currency)}
      </td>
      <td className="px-4 py-3">
        <StatusBadge status={request.status} />
        {request.decision_note && (
          <p className="mt-1 max-w-56 text-xs text-zinc-500">
            {request.decision_note}
          </p>
        )}
      </td>
      <td className="px-4 py-3 text-xs text-zinc-600">
        {request.decided_by
          ? `${namesById.get(request.decided_by) ?? "Approver"} · ${request.decided_at?.slice(0, 10) ?? ""}`
          : "—"}
      </td>
      <td className="px-4 py-3">
        {canCancel && request.requested_by === ownId && (
          <form action={cancelApprovalRequest}>
            <input name="id" type="hidden" value={request.id} />
            <button className="min-h-9 rounded-lg border border-zinc-300 px-3 text-xs font-medium hover:bg-zinc-50">
              Cancel
            </button>
          </form>
        )}
      </td>
    </tr>
  );
}

async function RuleRow({
  isAdmin,
  rule,
}: {
  isAdmin: boolean;
  rule: {
    id: string;
    name: string;
    entity_type: string;
    min_amount: number | null;
    max_amount: number | null;
    approver_role: string;
    priority: number;
    is_active: boolean;
  };
}) {
  await io();
  const range =
    rule.min_amount === null && rule.max_amount === null
      ? "Any amount"
      : `${rule.min_amount?.toFixed(2) ?? "0.00"} – ${rule.max_amount?.toFixed(2) ?? "∞"}`;
  return (
    <tr className="border-b border-zinc-100 align-top">
      <td className="px-4 py-3 font-medium">{rule.name}</td>
      <td className="px-4 py-3">{rule.entity_type}</td>
      <td className="px-4 py-3 text-right tabular-nums">{range}</td>
      <td className="px-4 py-3 capitalize">{rule.approver_role}</td>
      <td className="px-4 py-3 text-right tabular-nums">{rule.priority}</td>
      <td className="px-4 py-3">{rule.is_active ? "Yes" : "No"}</td>
      {isAdmin && (
        <td className="px-4 py-3">
          <details>
            <summary className="cursor-pointer text-xs font-medium underline">
              Edit
            </summary>
            <form
              action={updateApprovalRule}
              className="absolute z-10 mt-2 w-96 space-y-3 rounded-xl border border-zinc-200 bg-white p-4 shadow-lg"
            >
              <input name="id" type="hidden" value={rule.id} />
              <RuleFields rule={rule} />
              <button className="min-h-10 w-full rounded-lg border border-zinc-300 px-4 text-sm font-medium hover:bg-zinc-50">
                Save changes
              </button>
            </form>
          </details>
        </td>
      )}
    </tr>
  );
}

async function RuleFields({
  rule,
}: {
  rule?: {
    name: string;
    entity_type: string;
    min_amount: number | null;
    max_amount: number | null;
    approver_role: string;
    priority: number;
    is_active: boolean;
  };
}) {
  await io();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block space-y-1 text-sm font-medium sm:col-span-2">
        Name
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2"
          defaultValue={rule?.name ?? ""}
          maxLength={160}
          name="name"
          required
        />
      </label>
      <label className="block space-y-1 text-sm font-medium">
        Entity type
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2"
          defaultValue={rule?.entity_type ?? ""}
          maxLength={60}
          name="entity_type"
          placeholder="e.g. expense"
          required
        />
      </label>
      <label className="block space-y-1 text-sm font-medium">
        Approver role
        <select
          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2"
          defaultValue={rule?.approver_role ?? "manager"}
          name="approver_role"
        >
          <option value="manager">Manager</option>
          <option value="admin">Admin</option>
        </select>
      </label>
      <label className="block space-y-1 text-sm font-medium">
        Min amount
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2"
          defaultValue={rule?.min_amount ?? ""}
          maxLength={20}
          name="min_amount"
          step="0.01"
          type="number"
        />
      </label>
      <label className="block space-y-1 text-sm font-medium">
        Max amount
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2"
          defaultValue={rule?.max_amount ?? ""}
          maxLength={20}
          name="max_amount"
          step="0.01"
          type="number"
        />
      </label>
      <label className="block space-y-1 text-sm font-medium">
        Priority (lower first)
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2"
          defaultValue={rule?.priority ?? 100}
          maxLength={7}
          name="priority"
          required
          type="number"
        />
      </label>
      <label className="flex items-center gap-2 self-end pb-2 text-sm font-medium">
        <input
          defaultChecked={rule?.is_active ?? true}
          name="is_active"
          type="checkbox"
          value="on"
        />
        Active
      </label>
    </div>
  );
}
