import { io } from "next/cache";
import { notFound } from "next/navigation";
import {
  createAsset,
  deleteAsset,
  updateAsset,
} from "@/app/admin/office/actions";
import { requireStaffProfile } from "@/lib/auth/guards";
import { isOfficeAdminEnabled } from "@/lib/office/availability";
import {
  assetCategoryLabels,
  assetStatusLabels,
  canManageOffice,
} from "@/lib/office/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  OfficeAssetCategory,
  OfficeAssetStatus,
} from "@/lib/supabase/database.types";

type AssetsPageProps = PageProps<"/admin/office/assets">;

const staffRoles = [
  "super_admin",
  "admin",
  "manager",
  "employee",
  "accountant",
] as const;

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:border-zinc-500 focus:outline-none";
const labelClass = "mb-1 block text-xs font-medium text-zinc-600";
const buttonClass =
  "rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50";
const smallButtonClass =
  "rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50";

export default async function AssetsPage({ searchParams }: AssetsPageProps) {
  await io();
  const params = await searchParams;
  if (!isOfficeAdminEnabled()) notFound();

  const profile = await requireStaffProfile();
  const manager = canManageOffice(profile.role);
  const supabase = await createSupabaseServerClient();

  const assetsResult = await supabase
    .from("office_assets")
    .select("*")
    .order("name")
    .limit(500);

  if (assetsResult.error) throw assetsResult.error;
  const assets = assetsResult.data;

  const assigneeIds = [...new Set(assets.map((a) => a.assigned_to).filter(Boolean))] as string[];
  const profilesById = new Map<
    string,
    { id: string; full_name: string | null; email: string }
  >();
  if (assigneeIds.length > 0) {
    const { data: profiles, error } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("id", assigneeIds);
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

  const nameOf = (id: string | null) =>
    id ? (profilesById.get(id)?.full_name ?? profilesById.get(id)?.email ?? "—") : "—";

  const statusCounts = new Map<OfficeAssetStatus, number>();
  for (const a of assets) {
    statusCounts.set(a.status, (statusCounts.get(a.status) ?? 0) + 1);
  }

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Office
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Asset register
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
          Track company assets — equipment, devices, furniture, vehicles — and
          who they are assigned to. All staff can view; managers and admins
          manage the register.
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
        {(Object.keys(assetStatusLabels) as OfficeAssetStatus[]).map((s) => (
          <div
            key={s}
            className="rounded-xl border border-zinc-200 bg-white p-4"
          >
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
              {assetStatusLabels[s]}
            </p>
            <p className="mt-1 text-2xl font-semibold text-zinc-900">
              {statusCounts.get(s) ?? 0}
            </p>
          </div>
        ))}
      </section>

      {manager && (
        <form
          action={createAsset}
          className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5"
        >
          <h2 className="text-base font-semibold">Register asset</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className={labelClass} htmlFor="as-name">
                Name
              </label>
              <input
                id="as-name"
                name="name"
                required
                maxLength={200}
                className={inputClass}
                placeholder="e.g. MacBook Pro 14"
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="as-category">
                Category
              </label>
              <select
                id="as-category"
                name="category"
                className={inputClass}
                defaultValue="equipment"
              >
                {(
                  Object.keys(assetCategoryLabels) as OfficeAssetCategory[]
                ).map((c) => (
                  <option key={c} value={c}>
                    {assetCategoryLabels[c]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="as-serial">
                Serial number
              </label>
              <input
                id="as-serial"
                name="serial_number"
                maxLength={120}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="as-status">
                Status
              </label>
              <select
                id="as-status"
                name="status"
                className={inputClass}
                defaultValue="in_stock"
              >
                {(
                  Object.keys(assetStatusLabels) as OfficeAssetStatus[]
                ).map((s) => (
                  <option key={s} value={s}>
                    {assetStatusLabels[s]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="as-assignee">
                Assigned to
              </label>
              <select
                id="as-assignee"
                name="assigned_to"
                className={inputClass}
                defaultValue=""
              >
                <option value="">Unassigned</option>
                {staffOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name ?? s.email}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="as-purchase">
                Purchase date
              </label>
              <input
                id="as-purchase"
                name="purchase_date"
                type="date"
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass} htmlFor="as-notes">
                Notes
              </label>
              <input
                id="as-notes"
                name="notes"
                maxLength={2000}
                className={inputClass}
              />
            </div>
          </div>
          <button type="submit" className={buttonClass}>
            Register asset
          </button>
        </form>
      )}

      {assets.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600">
          No assets registered yet.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
          <table className="min-w-full divide-y divide-zinc-200 text-sm">
            <thead className="bg-zinc-50 text-left text-xs font-medium uppercase tracking-wide text-zinc-500">
              <tr>
                <th className="px-4 py-3">Asset</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Serial</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Assigned to</th>
                <th className="px-4 py-3">Purchased</th>
                {manager && <th className="px-4 py-3">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {assets.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-zinc-900">{a.name}</p>
                    {a.notes && (
                      <p className="text-xs text-zinc-500">{a.notes}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-zinc-700">
                    {assetCategoryLabels[a.category]}
                  </td>
                  <td className="px-4 py-3 text-zinc-700">
                    {a.serial_number ?? "—"}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700">
                      {assetStatusLabels[a.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-zinc-700">
                    {nameOf(a.assigned_to)}
                  </td>
                  <td className="px-4 py-3 text-zinc-700">
                    {a.purchase_date ?? "—"}
                  </td>
                  {manager && (
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <form action={updateAsset} className="flex gap-1">
                          <input type="hidden" name="id" value={a.id} />
                          <input type="hidden" name="name" value={a.name} />
                          <input
                            type="hidden"
                            name="category"
                            value={a.category}
                          />
                          <input
                            type="hidden"
                            name="serial_number"
                            value={a.serial_number ?? ""}
                          />
                          <input
                            type="hidden"
                            name="purchase_date"
                            value={a.purchase_date ?? ""}
                          />
                          <input
                            type="hidden"
                            name="notes"
                            value={a.notes ?? ""}
                          />
                          <select
                            name="status"
                            defaultValue={a.status}
                            className="rounded-md border border-zinc-300 px-2 py-1 text-xs"
                          >
                            {(
                              Object.keys(assetStatusLabels) as OfficeAssetStatus[]
                            ).map((s) => (
                              <option key={s} value={s}>
                                {assetStatusLabels[s]}
                              </option>
                            ))}
                          </select>
                          <select
                            name="assigned_to"
                            defaultValue={a.assigned_to ?? ""}
                            className="rounded-md border border-zinc-300 px-2 py-1 text-xs"
                          >
                            <option value="">Unassigned</option>
                            {staffOptions.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.full_name ?? s.email}
                              </option>
                            ))}
                          </select>
                          <button type="submit" className={smallButtonClass}>
                            Save
                          </button>
                        </form>
                        <form action={deleteAsset}>
                          <input type="hidden" name="id" value={a.id} />
                          <button
                            type="submit"
                            className="rounded-md border border-red-200 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                          >
                            Delete
                          </button>
                        </form>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
