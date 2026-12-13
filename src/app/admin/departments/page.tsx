import { io } from "next/cache";
import { notFound } from "next/navigation";
import { requireAdminMfaProfile } from "@/lib/auth/guards";
import { isDepartmentsEnabled } from "@/lib/departments/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { StarterDepartmentsButton } from "./department-actions";

export const instant = false;

export default async function DepartmentsPage() {
  await io();
  if (!isDepartmentsEnabled()) notFound();

  const profile = await requireAdminMfaProfile();
  const supabase = await createSupabaseServerClient();
  const { data: departments, error } = await supabase
    .from("departments")
    .select("id,name,address,audience,is_restricted,description,active")
    .order("name");
  if (error) throw error;

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Desk"
        title="Departments"
        description="Manage department addresses and membership routing."
      />
      {profile.role === "super_admin" && (
        <Card className="p-5">
          <StarterDepartmentsButton />
        </Card>
      )}
      {!departments?.length ? (
        <EmptyState
          title="No departments"
          description="Use Create starter departments to add the reference data."
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 text-xs uppercase tracking-wide text-zinc-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Address</th>
                <th className="px-4 py-3">Audience</th>
                <th className="px-4 py-3">Access</th>
              </tr>
            </thead>
            <tbody>
              {departments.map((department) => (
                <tr className="border-b border-zinc-100 last:border-0" key={department.id}>
                  <td className="px-4 py-3 font-medium">{department.name}</td>
                  <td className="px-4 py-3">{department.address}</td>
                  <td className="px-4 py-3">{department.audience.replace("_", " ")}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={department.is_restricted ? "restricted" : department.active ? "active" : "inactive"} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
