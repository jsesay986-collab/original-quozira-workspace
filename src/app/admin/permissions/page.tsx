import { io } from "next/cache";
import { requireAdminProfile } from "@/lib/auth/guards";
import { Card, PageHeader } from "@/components/ui";

export const metadata = {
  title: "Role permissions | Quozira Workspace",
};

const rows = [
  ["Workspace administration", "Full", "Manage workspace", "None", "None", "None", "None"],
  ["Staff accounts and roles", "Full", "Manage staff; cannot manage super admins", "None", "None", "None", "None"],
  ["Client companies", "Full", "Full", "Assigned only", "Assigned only", "None", "Own active company"],
  ["Projects and tasks", "Full", "Full", "Assigned", "Assigned work", "None", "Own projects / visible tasks"],
  ["Work requests", "Full", "Full", "Assigned clients", "Assigned work", "None", "Submit and view own"],
  ["Tickets and conversations", "Full", "Full", "Assigned", "Assigned", "None", "Own company"],
  ["Time entries", "Full", "Full", "Assigned clients/projects", "Create/view permitted", "None", "Monthly totals only"],
  ["Company finance", "Full + AAL2", "With grant + AAL2", "With grant + AAL2", "With grant + AAL2", "View/full grant + AAL2", "None"],
  ["Finance permission grants", "Manage", "None", "None", "None", "None", "None"],
  ["Documents", "Full", "Full", "Assigned", "Assigned", "None", "Client-visible only"],
  ["Reports", "Full", "Workspace reports", "Assigned scope", "Assigned scope", "None", "None"],
  ["Audit logs", "Full read", "Ordinary logs", "None", "None", "Finance events if granted", "None"],
] as const;

export default async function PermissionsPage() {
  await io();
  await requireAdminProfile();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Role permissions"
        description="Read-only permission boundaries. Database policies and server guards remain the final enforcement."
      />

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[980px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Area</th>
              <th className="px-4 py-3">Super admin</th>
              <th className="px-4 py-3">Admin</th>
              <th className="px-4 py-3">Manager</th>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Accountant</th>
              <th className="px-4 py-3">Client</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr className="border-b border-slate-100 last:border-0" key={row[0]}>
                {row.map((cell, index) => (
                  <td
                    className={
                      index === 0
                        ? "px-4 py-3 font-medium text-slate-950"
                        : "px-4 py-3 text-slate-700"
                    }
                    key={`${row[0]}-${index}`}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card className="border-blue-200 bg-blue-50 p-5">
        <h2 className="font-semibold text-blue-950">Finance access is separate</h2>
        <p className="mt-2 text-sm leading-6 text-blue-900">
          Role membership does not automatically grant company-finance access.
          Only the Super Administrator can grant, change or revoke finance levels,
          and every finance action requires AAL2.
        </p>
      </Card>
    </div>
  );
}
