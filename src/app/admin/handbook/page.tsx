import { requireRole } from "@/lib/auth/guards";
import { Card, PageHeader } from "@/components/ui";

export const metadata = {
  title: "Staff handbook | Quozira Workspace",
};

export default async function StaffHandbookPage() {
  const profile = await requireRole([
    "super_admin",
    "admin",
    "manager",
    "employee",
    "accountant",
  ]);
  const isAccountant = profile.role === "accountant";
  const isAdmin =
    profile.role === "super_admin" || profile.role === "admin";

  return (
    <div className="mx-auto max-w-4xl space-y-7">
      <PageHeader
        eyebrow="Training"
        title="Staff handbook"
        description="Short operating guidance for everyday Workspace work."
      />

      {isAdmin && (
        <Card className="space-y-4">
          <h2 className="text-lg font-semibold">Admin daily tasks</h2>
          <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-700">
            <li>Sign in and complete MFA.</li>
            <li>Review the overview, client activity, open work requests and support tickets.</li>
            <li>Create or invite client and staff accounts only for approved purposes.</li>
            <li>Assign the lowest role and client scope needed.</li>
            <li>Review audit logs for unexpected role, export, deletion or login activity.</li>
          </ol>
        </Card>
      )}

      {isAccountant && (
        <Card className="space-y-4">
          <h2 className="text-lg font-semibold">Accountant tasks</h2>
          <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-700">
            <li>Complete MFA before opening Finance.</li>
            <li>Record payments and expenses with clear dates, references and categories.</li>
            <li>Upload only permitted receipts; void or edit records with a required reason.</li>
            <li>Export only the needed date range and store CSV copies securely outside the repository.</li>
            <li>Do not use deletion instead of void or history controls.</li>
          </ol>
        </Card>
      )}

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">Agent and assigned-staff tasks</h2>
        <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-700">
          <li>Use only clients and projects assigned to you.</li>
          <li>Keep internal notes separate from client-visible replies and tasks.</li>
          <li>Record work hours against assigned work only.</li>
          <li>Update support tickets and work requests with accurate status.</li>
          <li>Never share passwords, MFA codes or another client&apos;s information.</li>
        </ol>
      </Card>

      <Card className="space-y-3 border-amber-200 bg-amber-50">
        <h2 className="text-lg font-semibold text-amber-950">Security reminder</h2>
        <p className="text-sm leading-6 text-amber-900">
          Report lost MFA devices, unexpected access or a wrong client view immediately.
          Do not disable MFA or use ad-hoc database access to fix an account.
        </p>
      </Card>
    </div>
  );
}
