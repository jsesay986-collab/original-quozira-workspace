import { io } from "next/cache";
import { notFound } from "next/navigation";
import {
  cancelLeaveRequest,
  createLeaveType,
  requestLeave,
  reviewLeaveRequest,
  updateLeaveType,
} from "@/app/admin/hr/actions";
import { requireStaffProfile } from "@/lib/auth/guards";
import { isHrLeaveEnabled } from "@/lib/hr/leave-availability";
import { canManageLeave, leaveStatusLabels } from "@/lib/hr/leave";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { LeaveRequestStatus } from "@/lib/supabase/database.types";

type LeavePageProps = PageProps<"/admin/hr/leave">;

const staffRoles = [
  "super_admin",
  "admin",
  "manager",
  "employee",
  "accountant",
] as const;

export default async function LeavePage({ searchParams }: LeavePageProps) {
  const params = await searchParams;
  if (!isHrLeaveEnabled()) notFound();

  const profile = await requireStaffProfile();
  const manager = canManageLeave(profile.role);
  const supabase = await createSupabaseServerClient();

  const [typesResult, requestsResult, usageResult] = await Promise.all([
    supabase.from("leave_types").select("*").order("name"),
    supabase
      .from("leave_requests")
      .select("*")
      .order("start_date", { ascending: false })
      .limit(200),
    supabase.rpc("hr_leave_usage", {}),
  ]);

  if (typesResult.error) throw typesResult.error;
  if (requestsResult.error) throw requestsResult.error;

  const requests = requestsResult.data;
  const employeeIds = [...new Set(requests.map((r) => r.employee_id))];
  const profilesById = new Map<
    string,
    { id: string; full_name: string | null; email: string }
  >();

  if (employeeIds.length > 0) {
    const { data: profiles, error } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("id", employeeIds);
    if (error) throw error;
    for (const p of profiles ?? []) profilesById.set(p.id, p);
  }

  let staffOptions: { id: string; full_name: string | null; email: string }[] =
    [];
  if (manager) {
    const { data: staff, error } = await supabase
      .from("profiles")
      .select("id, full_name, email, role, status")
      .in("role", [...staffRoles])
      .eq("status", "active")
      .order("full_name");
    if (error) throw error;
    staffOptions = staff ?? [];
  }

  const types = typesResult.data;
  const activeTypes = types.filter((t) => t.is_active);
  const usage = usageResult.error ? [] : (usageResult.data ?? []);
  const usageYear = new Date().getFullYear();
  const typeName = new Map(types.map((t) => [t.id, t.name]));

  const pendingForReview = manager
    ? requests.filter((r) => r.status === "pending" && r.employee_id !== profile.id)
    : [];
  const myRequests = manager
    ? requests
    : requests.filter((r) => r.employee_id === profile.id);

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          People
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Leave</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
          Request time off and track approvals. Employees see their own
          requests; managers and admins can review pending requests and manage
          leave types.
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

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {usage.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600 sm:col-span-2 xl:col-span-4">
            Leave balances are unavailable right now.
            {usageResult.error ? ` (${usageResult.error.message})` : ""}
          </p>
        ) : (
          usage.map((row) => (
            <article
              className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm"
              key={row.leave_type_id}
            >
              <h2 className="text-sm font-medium text-zinc-600">
                {row.leave_type_name}
                {!row.is_paid && " (unpaid)"}
              </h2>
              <p className="mt-2 text-2xl font-semibold tabular-nums">
                {row.remaining_days}
                <span className="ml-1 text-sm font-normal text-zinc-500">
                  / {row.entitled_days} days left
                </span>
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                {row.used_days} used in {usageYear}
              </p>
            </article>
          ))
        )}
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold">Request leave</h2>
        <form action={requestLeave} className="mt-4 grid gap-4 md:grid-cols-3">
          {manager && (
            <label className="space-y-2 text-sm font-medium">
              Employee
              <select
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2"
                name="employee_id"
                required
                defaultValue={profile.id}
              >
                {staffOptions.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.full_name?.trim() || member.email}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="space-y-2 text-sm font-medium">
            Leave type
            <select
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2"
              name="leave_type_id"
              required
            >
              <option disabled value="">
                Choose a type
              </option>
              {activeTypes.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                  {type.is_paid ? "" : " (unpaid)"}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-2 text-sm font-medium">
            Start date
            <input
              className="w-full rounded-lg border border-zinc-300 px-3 py-2"
              name="start_date"
              required
              type="date"
            />
          </label>
          <label className="space-y-2 text-sm font-medium">
            End date
            <input
              className="w-full rounded-lg border border-zinc-300 px-3 py-2"
              name="end_date"
              required
              type="date"
            />
          </label>
          <label className="space-y-2 text-sm font-medium md:col-span-2">
            Reason (optional)
            <input
              className="w-full rounded-lg border border-zinc-300 px-3 py-2"
              maxLength={4000}
              name="reason"
            />
          </label>
          <div className="flex items-end">
            <button className="min-h-11 w-full rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-700">
              Submit request
            </button>
          </div>
        </form>
        <p className="mt-3 text-xs text-zinc-500">
          Leave days are counted as whole days between the start and end dates,
          inclusive. Overlapping pending or approved requests are rejected.
        </p>
      </section>

      {pendingForReview.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold">
            Pending approvals ({pendingForReview.length})
          </h2>
          <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
                  <th className="px-4 py-3 font-medium">Employee</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Dates</th>
                  <th className="px-4 py-3 text-right font-medium">Days</th>
                  <th className="px-4 py-3 font-medium">Reason</th>
                  <th className="px-4 py-3 font-medium">Decision</th>
                </tr>
              </thead>
              <tbody>
                {pendingForReview.map((request) => (
                  <ReviewRow
                    employeeName={
                      profilesById.get(request.employee_id)?.full_name ??
                      profilesById.get(request.employee_id)?.email ??
                      "Staff member"
                    }
                    key={request.id}
                    request={request}
                    typeName={typeName.get(request.leave_type_id) ?? "—"}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">
          {manager ? "All leave requests" : "My leave requests"}
        </h2>
        {myRequests.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600">
            No leave requests yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
                  {manager && <th className="px-4 py-3 font-medium">Employee</th>}
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Dates</th>
                  <th className="px-4 py-3 text-right font-medium">Days</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Reason</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {myRequests.map((request) => (
                  <RequestRow
                    canCancel={
                      request.status === "pending" &&
                      (request.employee_id === profile.id || manager)
                    }
                    employeeName={
                      profilesById.get(request.employee_id)?.full_name ??
                      profilesById.get(request.employee_id)?.email ??
                      "Staff member"
                    }
                    key={request.id}
                    manager={manager}
                    request={request}
                    typeName={typeName.get(request.leave_type_id) ?? "—"}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {manager && (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold">Leave types</h2>
          <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Paid</th>
                  <th className="px-4 py-3 text-right font-medium">
                    Entitlement
                  </th>
                  <th className="px-4 py-3 font-medium">Active</th>
                  <th className="px-4 py-3 font-medium">Edit</th>
                </tr>
              </thead>
              <tbody>
                {types.map((type) => (
                  <LeaveTypeRow key={type.id} type={type} />
                ))}
              </tbody>
            </table>
          </div>
          <details className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
            <summary className="cursor-pointer text-sm font-medium underline">
              Add a leave type
            </summary>
            <form action={createLeaveType} className="mt-4 space-y-3">
              <LeaveTypeFields />
              <button className="min-h-11 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-700">
                Create leave type
              </button>
            </form>
          </details>
        </section>
      )}
    </div>
  );
}

function statusBadgeClass(status: LeaveRequestStatus) {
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

function StatusBadge({ status }: { status: LeaveRequestStatus }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-1 text-xs font-medium ${statusBadgeClass(status)}`}
    >
      {leaveStatusLabels[status]}
    </span>
  );
}

async function ReviewRow({
  employeeName,
  request,
  typeName,
}: {
  employeeName: string;
  request: {
    id: string;
    start_date: string;
    end_date: string;
    days: number;
    reason: string | null;
  };
  typeName: string;
}) {
  await io();
  return (
    <tr className="border-b border-zinc-100 align-top">
      <td className="px-4 py-3 font-medium">{employeeName}</td>
      <td className="px-4 py-3">{typeName}</td>
      <td className="px-4 py-3 whitespace-nowrap">
        {request.start_date} → {request.end_date}
      </td>
      <td className="px-4 py-3 text-right tabular-nums">{request.days}</td>
      <td className="max-w-56 px-4 py-3 text-zinc-600">{request.reason ?? "—"}</td>
      <td className="px-4 py-3">
        <form action={reviewLeaveRequest} className="flex flex-wrap items-center gap-2">
          <input name="id" type="hidden" value={request.id} />
          <input
            className="w-36 rounded-lg border border-zinc-300 px-2 py-1.5 text-xs"
            maxLength={2000}
            name="review_note"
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
  canCancel,
  employeeName,
  manager,
  request,
  typeName,
}: {
  canCancel: boolean;
  employeeName: string;
  manager: boolean;
  request: {
    id: string;
    start_date: string;
    end_date: string;
    days: number;
    status: LeaveRequestStatus;
    reason: string | null;
    review_note: string | null;
  };
  typeName: string;
}) {
  await io();
  return (
    <tr className="border-b border-zinc-100 align-top">
      {manager && <td className="px-4 py-3 font-medium">{employeeName}</td>}
      <td className="px-4 py-3">{typeName}</td>
      <td className="px-4 py-3 whitespace-nowrap">
        {request.start_date} → {request.end_date}
      </td>
      <td className="px-4 py-3 text-right tabular-nums">{request.days}</td>
      <td className="px-4 py-3">
        <StatusBadge status={request.status} />
        {request.review_note && (
          <p className="mt-1 max-w-56 text-xs text-zinc-500">
            {request.review_note}
          </p>
        )}
      </td>
      <td className="max-w-56 px-4 py-3 text-zinc-600">{request.reason ?? "—"}</td>
      <td className="px-4 py-3">
        {canCancel && (
          <form action={cancelLeaveRequest}>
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

async function LeaveTypeRow({
  type,
}: {
  type: {
    id: string;
    name: string;
    is_paid: boolean;
    default_entitlement_days: number | null;
    is_active: boolean;
  };
}) {
  await io();
  return (
    <tr className="border-b border-zinc-100 align-top">
      <td className="px-4 py-3 font-medium">{type.name}</td>
      <td className="px-4 py-3">{type.is_paid ? "Paid" : "Unpaid"}</td>
      <td className="px-4 py-3 text-right tabular-nums">
        {type.default_entitlement_days ?? "—"}
      </td>
      <td className="px-4 py-3">{type.is_active ? "Yes" : "No"}</td>
      <td className="px-4 py-3">
        <details>
          <summary className="cursor-pointer text-xs font-medium underline">
            Edit
          </summary>
          <form
            action={updateLeaveType}
            className="absolute z-10 mt-2 w-80 space-y-3 rounded-xl border border-zinc-200 bg-white p-4 shadow-lg"
          >
            <input name="id" type="hidden" value={type.id} />
            <LeaveTypeFields type={type} />
            <button className="min-h-10 w-full rounded-lg border border-zinc-300 px-4 text-sm font-medium hover:bg-zinc-50">
              Save changes
            </button>
          </form>
        </details>
      </td>
    </tr>
  );
}

async function LeaveTypeFields({
  type,
}: {
  type?: {
    name: string;
    is_paid: boolean;
    default_entitlement_days: number | null;
    is_active: boolean;
  };
}) {
  await io();
  return (
    <>
      <label className="block space-y-1 text-sm font-medium">
        Name
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2"
          defaultValue={type?.name ?? ""}
          maxLength={120}
          name="name"
          required
        />
      </label>
      <label className="block space-y-1 text-sm font-medium">
        Default entitlement (days, optional)
        <input
          className="w-full rounded-lg border border-zinc-300 px-3 py-2"
          defaultValue={type?.default_entitlement_days ?? ""}
          maxLength={8}
          name="default_entitlement_days"
          step="0.1"
          type="number"
        />
      </label>
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          defaultChecked={type?.is_paid ?? true}
          name="is_paid"
          type="checkbox"
          value="on"
        />
        Paid leave
      </label>
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          defaultChecked={type?.is_active ?? true}
          name="is_active"
          type="checkbox"
          value="on"
        />
        Active
      </label>
    </>
  );
}
