import {
  createStarterExpenseCategories,
  createExpenseCategory,
  updateExpenseCategory,
} from "@/app/finance/actions";
import { requireFinanceAccess, userHasFinanceAccess } from "@/lib/finance/access";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";

type CategoriesPageProps = PageProps<"/finance/categories">;

export default async function CategoriesPage({
  searchParams,
}: CategoriesPageProps) {
  const params = await searchParams;
  const { profile, supabase } = await requireFinanceAccess("view");
  const [categoryResult, canEdit] = await Promise.all([
    supabase
      .from("expense_categories")
      .select("*")
      .order("name"),
    userHasFinanceAccess(profile, "full"),
  ]);

  if (categoryResult.error) {
    console.error("Expense category list failed", {
      code: categoryResult.error.code,
    });
    return (
      <div className="space-y-7">
        <PageHeader eyebrow="Finance" title="Expense categories" />
        <Card className="border-amber-200 bg-amber-50 p-5">
          <h2 className="font-semibold text-amber-950">
            Categories unavailable
          </h2>
          <p className="mt-2 text-sm leading-6 text-amber-900">
            The hosted expense-category table or finance permission could not
            be read. No category list is shown until the database state is verified.
          </p>
        </Card>
      </div>
    );
  }

  const categories = categoryResult.data;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Finance"
        title="Expense categories"
        description="Categories can be renamed or deactivated. They are retained for existing expense history."
      />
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

      {canEdit && (
        <Card>
          {profile.role === "super_admin" && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-5">
              <div>
                <h2 className="text-sm font-semibold">Starter categories</h2>
                <p className="mt-1 text-sm text-zinc-600">
                  Add the common Quozira expense categories without replacing existing names.
                </p>
              </div>
              <form action={createStarterExpenseCategories}>
                <button
                  className="min-h-11 rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] px-4 py-2.5 text-sm font-medium text-slate-800 shadow-sm transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] motion-reduce:transition-none"
                  type="submit"
                >
                  Create starter categories
                </button>
              </form>
            </div>
          )}
          <h2 className="text-lg font-semibold">Add category</h2>
          <form action={createExpenseCategory} className="mt-4 flex flex-wrap items-end gap-3">
            <label className="min-w-64 flex-1 space-y-2 text-sm font-medium">
              Category name
              <input
                className="min-h-11 w-full rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
                maxLength={120}
                name="name"
                required
              />
            </label>
            <button className="min-h-11 rounded-[var(--brand-radius-sm)] bg-[var(--brand-blue)] px-4 text-sm font-medium text-white shadow-sm transition hover:bg-[var(--brand-blue-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] motion-reduce:transition-none">
              Add category
            </button>
          </form>
        </Card>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Category list</h2>
        {categories.length === 0 ? (
          <EmptyState
            title="No expense categories yet"
            description="Create a category to make it available in the expense form."
          />
        ) : (
          categories.map((category) => (
            <article
              className="space-y-2"
              key={category.id}
            >
              {canEdit ? (
                <Card className="p-4">
                <form action={updateExpenseCategory} className="flex flex-wrap items-end gap-3">
                  <input name="id" type="hidden" value={category.id} />
                  <label className="min-w-64 flex-1 space-y-2 text-sm font-medium">
                    Name
                    <input
                      className="min-h-11 w-full rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
                      defaultValue={category.name}
                      maxLength={120}
                      name="name"
                      required
                    />
                  </label>
                  <label className="flex items-center gap-2 pb-2 text-sm">
                    <input
                      defaultChecked={category.is_active}
                      name="is_active"
                      type="checkbox"
                    />
                    Active for new expenses
                  </label>
                  <button className="min-h-11 rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] px-4 text-sm font-medium shadow-sm transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] motion-reduce:transition-none">
                    Save
                  </button>
                </form>
                </Card>
              ) : (
                <Card className="flex items-center justify-between gap-3 p-4">
                  <p className="font-medium">{category.name}</p>
                  <StatusBadge status={category.is_active ? "active" : "inactive"} />
                </Card>
              )}
            </article>
          ))
        )}
      </section>
    </div>
  );
}
