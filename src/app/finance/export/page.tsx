import { currentMonth, getMonthRange } from "@/lib/finance/data";
import { requireFinanceAccess } from "@/lib/finance/access";
import { isFinanceSoftDeleteEnabled } from "@/lib/finance/availability";
import { PageHeader } from "@/components/ui";

export default async function FinanceExportPage() {
  await requireFinanceAccess("full");
  const softDeleteEnabled = isFinanceSoftDeleteEnabled();
  const defaultRange = getMonthRange(currentMonth());

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Finance"
        title="CSV export"
        description="Export one record type and date range at a time. Files use UTF-8 with a header row and are formatted for Excel. Voided records are excluded unless you choose to include them."
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <ExportForm
          defaultFrom={defaultRange.from}
          defaultThrough={defaultRange.through}
          softDeleteEnabled={softDeleteEnabled}
          recordType="payments"
          title="Payments"
        />
        <ExportForm
          defaultFrom={defaultRange.from}
          defaultThrough={defaultRange.through}
          softDeleteEnabled={softDeleteEnabled}
          recordType="expenses"
          title="Expenses"
        />
      </div>
      <CategoryExportForm />
    </div>
  );
}

function CategoryExportForm() {
  return (
    <form
      action="/api/finance/export"
      className="space-y-4 rounded-[var(--brand-radius-lg)] border border-[var(--brand-border)] bg-white p-5 shadow-[var(--brand-shadow-card)]"
      method="get"
    >
      <input name="type" type="hidden" value="categories" />
      <h2 className="text-lg font-semibold">Expense categories</h2>
      <p className="text-sm text-zinc-600">
        Exports active and deactivated categories, including their IDs and
        creation/update timestamps.
      </p>
      <button className="min-h-11 rounded-[var(--brand-radius-sm)] bg-[var(--brand-blue)] px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-[var(--brand-blue-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] motion-reduce:transition-none">
        Download categories CSV
      </button>
    </form>
  );
}

function ExportForm({
  defaultFrom,
  defaultThrough,
  softDeleteEnabled,
  recordType,
  title,
}: {
  defaultFrom: string;
  defaultThrough: string;
  softDeleteEnabled: boolean;
  recordType: "payments" | "expenses";
  title: string;
}) {
  return (
    <form
      action="/api/finance/export"
      className="space-y-4 rounded-[var(--brand-radius-lg)] border border-[var(--brand-border)] bg-white p-5 shadow-[var(--brand-shadow-card)]"
      method="get"
    >
      <input name="type" type="hidden" value={recordType} />
      <h2 className="text-lg font-semibold">{title}</h2>
      <label className="block space-y-2 text-sm font-medium">
        From
        <input
          className="min-h-11 w-full rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
          defaultValue={defaultFrom}
          name="from"
          required
          type="date"
        />
      </label>
      <label className="block space-y-2 text-sm font-medium">
        Through
        <input
          className="min-h-11 w-full rounded-[var(--brand-radius-sm)] border border-[var(--brand-border)] px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
          defaultValue={defaultThrough}
          name="through"
          required
          type="date"
        />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input name="include_voided" type="checkbox" value="on" />
        Include voided records
      </label>
      {softDeleteEnabled && (
        <label className="flex items-center gap-2 text-sm">
          <input name="include_deleted" type="checkbox" value="on" />
          Include deleted records
        </label>
      )}
      <button className="min-h-11 rounded-[var(--brand-radius-sm)] bg-[var(--brand-blue)] px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-[var(--brand-blue-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] motion-reduce:transition-none">
        Download {title.toLowerCase()} CSV
      </button>
    </form>
  );
}
