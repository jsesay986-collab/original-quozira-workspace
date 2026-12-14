import { io } from "next/cache";
import { notFound } from "next/navigation";
import {
  addOnboardingItem,
  deleteOnboardingItem,
  startOnboarding,
  toggleOnboardingItem,
} from "@/app/admin/hr/lifecycle-actions";
import { requireStaffProfile } from "@/lib/auth/guards";
import { isHrLifecycleEnabled } from "@/lib/hr/lifecycle-availability";
import {
  canManageHr,
  onboardingCategoryLabels,
} from "@/lib/hr/lifecycle";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { HrOnboardingCategory } from "@/lib/supabase/database.types";

type OnboardingPageProps = PageProps<"/admin/hr/onboarding">;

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

export default async function OnboardingPage({
  searchParams,
}: OnboardingPageProps) {
  await io();
  const params = await searchParams;
  if (!isHrLifecycleEnabled()) notFound();

  const profile = await requireStaffProfile();
  const manager = canManageHr(profile.role);
  const supabase = await createSupabaseServerClient();

  const itemsResult = await supabase
    .from("hr_onboarding_items")
    .select("*")
    .order("employee_id")
    .order("sort_order")
    .limit(1000);

  if (itemsResult.error) throw itemsResult.error;
  const items = itemsResult.data;

  const employeeIds = [...new Set(items.map((i) => i.employee_id))];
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

  const byEmployee = new Map<
    string,
    typeof items
  >();
  for (const item of items) {
    const list = byEmployee.get(item.employee_id) ?? [];
    list.push(item);
    byEmployee.set(item.employee_id, list);
  }

  const visibleEmployees = manager
    ? [...byEmployee.keys()]
    : byEmployee.has(profile.id)
      ? [profile.id]
      : [];

  const nameOf = (id: string) =>
    profilesById.get(id)?.full_name ?? profilesById.get(id)?.email ?? id;

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-zinc-500">
          People
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Onboarding
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
          New-hire checklists. Employees see and complete their own items;
          managers can start the standard checklist for any staff member and
          manage items.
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

      {manager && (
        <section className="grid gap-4 lg:grid-cols-2">
          <form
            action={startOnboarding}
            className="flex items-end gap-3 rounded-xl border border-zinc-200 bg-white p-5"
          >
            <div className="flex-1">
              <label className={labelClass} htmlFor="ob-employee">
                Start standard checklist for
              </label>
              <select
                id="ob-employee"
                name="employee_id"
                className={inputClass}
                defaultValue={profile.id}
              >
                {staffOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name ?? s.email}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className={buttonClass}>
              Start onboarding
            </button>
          </form>

          <form
            action={addOnboardingItem}
            className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5"
          >
            <h2 className="text-base font-semibold">Add custom item</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="oi-employee">
                  Employee
                </label>
                <select
                  id="oi-employee"
                  name="employee_id"
                  className={inputClass}
                  defaultValue={profile.id}
                >
                  {staffOptions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name ?? s.email}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor="oi-category">
                  Category
                </label>
                <select
                  id="oi-category"
                  name="category"
                  className={inputClass}
                  defaultValue="general"
                >
                  {(
                    Object.keys(onboardingCategoryLabels) as HrOnboardingCategory[]
                  ).map((c) => (
                    <option key={c} value={c}>
                      {onboardingCategoryLabels[c]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className={labelClass} htmlFor="oi-label">
                Task
              </label>
              <input
                id="oi-label"
                name="label"
                required
                maxLength={300}
                className={inputClass}
                placeholder="e.g. Collect signed NDA"
              />
            </div>
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 text-sm text-zinc-700">
                <input
                  type="checkbox"
                  name="is_required"
                  defaultChecked
                  className="h-4 w-4 rounded border-zinc-300"
                />
                Required
              </label>
              <div className="flex-1">
                <label className={labelClass} htmlFor="oi-due">
                  Due date
                </label>
                <input
                  id="oi-due"
                  name="due_date"
                  type="date"
                  className={inputClass}
                />
              </div>
            </div>
            <button type="submit" className={buttonClass}>
              Add item
            </button>
          </form>
        </section>
      )}

      {!manager && (
        <section className="space-y-3">
          <form action={startOnboarding}>
            <button type="submit" className={buttonClass}>
              Start my onboarding checklist
            </button>
          </form>
        </section>
      )}

      {visibleEmployees.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-sm text-zinc-600">
          No onboarding items yet.
          {manager
            ? " Start a checklist for a new hire above."
            : " Ask HR to start your onboarding checklist."}
        </p>
      ) : (
        visibleEmployees.map((employeeId) => {
          const employeeItems = byEmployee.get(employeeId) ?? [];
          const done = employeeItems.filter((i) => i.is_done).length;
          return (
            <section
              key={employeeId}
              className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">{nameOf(employeeId)}</h2>
                <span className="text-sm text-zinc-500">
                  {done} of {employeeItems.length} complete
                </span>
              </div>
              <ul className="divide-y divide-zinc-100">
                {employeeItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="flex items-start gap-3">
                      <form action={toggleOnboardingItem}>
                        <input type="hidden" name="id" value={item.id} />
                        <input
                          type="hidden"
                          name="is_done"
                          value={item.is_done ? "false" : "true"}
                        />
                        <button
                          type="submit"
                          className={
                            item.is_done
                              ? "mt-0.5 flex h-5 w-5 items-center justify-center rounded border border-emerald-500 bg-emerald-500 text-white"
                              : "mt-0.5 flex h-5 w-5 items-center justify-center rounded border border-zinc-300 text-transparent hover:border-zinc-500"
                          }
                          aria-label={
                            item.is_done
                              ? `Mark "${item.label}" not done`
                              : `Mark "${item.label}" done`
                          }
                        >
                          ✓
                        </button>
                      </form>
                      <div>
                        <p
                          className={
                            item.is_done
                              ? "text-sm text-zinc-400 line-through"
                              : "text-sm font-medium text-zinc-900"
                          }
                        >
                          {item.label}
                        </p>
                        <p className="text-xs text-zinc-500">
                          {onboardingCategoryLabels[item.category]}
                          {item.is_required ? " · Required" : ""}
                          {item.due_date ? ` · Due ${item.due_date}` : ""}
                          {item.completed_at
                            ? ` · Done ${new Date(item.completed_at).toLocaleDateString()}`
                            : ""}
                        </p>
                      </div>
                    </div>
                    {manager && (
                      <form action={deleteOnboardingItem}>
                        <input type="hidden" name="id" value={item.id} />
                        <button
                          type="submit"
                          className="rounded-md border border-red-200 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          Remove
                        </button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}
