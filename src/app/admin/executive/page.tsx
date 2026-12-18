import Link from "next/link";
import { io } from "next/cache";
import { requireAdminProfile } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isCrmEnabled } from "@/lib/crm/availability";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import { isPhase5Enabled } from "@/lib/phase5/availability";
import { isHrLeaveEnabled } from "@/lib/hr/leave-availability";
import { isApprovalsEnabled } from "@/lib/approvals/availability";
import { isOfficeAdminEnabled } from "@/lib/office/availability";
import { isFinanceSoftDeleteEnabled } from "@/lib/finance/availability";
import { Card, PageHeader } from "@/components/ui";

export const instant = false;

export const metadata = {
  title: "Executive dashboard | Quozira Workspace",
};

type Money = Map<string, number>;
type ProjectMetricRow = {
  id: string;
  status: string;
  budget_total: number | null;
  cost_incurred: number | null;
};

function addMoney(map: Money, currency: string, amount: number) {
  map.set(currency, (map.get(currency) ?? 0) + Math.round(amount * 100));
}

function moneyEntries(map: Money) {
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
}

function formatMoney(cents: number, currency: string) {
  return `${(cents / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;
}

function isoDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

async function loadExecutiveData() {
  const supabase = await createSupabaseServerClient();
  const now = new Date();
  const today = isoDay(now);
  const monthStart = `${today.slice(0, 7)}-01`;
  const quarterStart = (() => {
    const month = now.getUTCMonth();
    const qMonth = Math.floor(month / 3) * 3;
    return `${now.getUTCFullYear()}-${String(qMonth + 1).padStart(2, "0")}-01`;
  })();
  const yearStart = `${now.getUTCFullYear()}-01-01`;
  const renewalHorizon = isoDay(
    new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000)
  );
  const softDelete = isFinanceSoftDeleteEnabled();

  const [
    invoicesResult,
    paymentsResult,
    expensesResult,
    bankResult,
    profilesResult,
    opportunitiesResult,
    contractsResult,
    leadsResult,
    projectsResult,
    ticketsResult,
    leaveResult,
    approvalsResult,
    meetingsResult,
  ] = await Promise.all([
    supabase
      .from("invoices")
      .select("id, invoice_number, client_id, status, issue_date, due_date, total, balance_due, currency")
      .limit(5000),
    supabase
      .from("payments_received")
      .select("received_on, amount, currency, status, deleted_at")
      .limit(5000),
    supabase
      .from("expenses")
      .select("expense_date, amount, currency, status, deleted_at")
      .limit(5000),
    supabase
      .from("bank_accounts")
      .select("id, name, currency, current_balance, is_active")
      .eq("is_active", true),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("status", "active"),
    isCrmEnabled()
      ? supabase
          .from("crm_opportunities")
          .select("id, stage, expected_value, currency")
          .limit(2000)
      : Promise.resolve({ data: [], error: null }),
    isCrmEnabled()
      ? supabase
          .from("crm_contracts")
          .select(
            "id, contract_number, title, status, contract_value, currency, renewal_date, end_date"
          )
          .limit(2000)
      : Promise.resolve({ data: [], error: null }),
    isCrmEnabled()
      ? supabase
          .from("crm_leads")
          .select("id", { count: "exact", head: true })
          .gte("created_at", `${monthStart}T00:00:00Z`)
      : Promise.resolve({ data: null, count: 0, error: null }),
    isPhase4Enabled()
      ? supabase
          .from("projects")
          .select("id, status, budget_total, cost_incurred")
          .limit(2000)
      : Promise.resolve({ data: [], error: null }),
    isPhase5Enabled()
      ? supabase
          .from("tickets")
          .select("id", { count: "exact", head: true })
          .in("status", ["open", "in_progress", "waiting_on_client"])
      : Promise.resolve({ data: null, count: 0, error: null }),
    isHrLeaveEnabled()
      ? supabase
          .from("leave_requests")
          .select("id", { count: "exact", head: true })
          .eq("status", "pending")
      : Promise.resolve({ data: null, count: 0, error: null }),
    isApprovalsEnabled()
      ? supabase
          .from("approval_requests")
          .select("id", { count: "exact", head: true })
          .eq("status", "pending")
      : Promise.resolve({ data: null, count: 0, error: null }),
    isOfficeAdminEnabled()
      ? supabase
          .from("office_meetings")
          .select("id", { count: "exact", head: true })
          .eq("status", "scheduled")
          .gte("starts_at", new Date().toISOString())
      : Promise.resolve({ data: null, count: 0, error: null }),
  ]);

  const failedSources: string[] = [];
  for (const [source, error] of [
    ["invoices", invoicesResult.error],
    ["payments", paymentsResult.error],
    ["expenses", expensesResult.error],
    ["bank accounts", bankResult.error],
    ["staff profiles", profilesResult.error],
    ["opportunities", opportunitiesResult.error],
    ["contracts", contractsResult.error],
    ["leads", leadsResult.error],
    ["support tickets", ticketsResult.error],
    ["leave requests", leaveResult.error],
    ["approvals", approvalsResult.error],
    ["meetings", meetingsResult.error],
  ] as const) {
    if (!error) continue;
    console.error("[executive-dashboard] Data query failed", {
      source,
      code: error.code,
      message: error.message,
    });
    failedSources.push(source);
  }

  let projects: ProjectMetricRow[] = [];
  let projectMetricsAvailable = !projectsResult.error;
  if (projectsResult.error) {
    console.error("[executive-dashboard] Project budget query failed", {
      code: projectsResult.error.code,
      message: projectsResult.error.message,
    });
    failedSources.push("project budget metrics");

    const projectFallbackResult = await supabase
      .from("projects")
      .select("id, status")
      .limit(2000);
    if (projectFallbackResult.error) {
      console.error("[executive-dashboard] Project count query failed", {
        code: projectFallbackResult.error.code,
        message: projectFallbackResult.error.message,
      });
      failedSources.push("projects");
    } else {
      projects = projectFallbackResult.data.map((project) => ({
        ...project,
        budget_total: null,
        cost_incurred: null,
      }));
      projectMetricsAvailable = false;
    }
  } else {
    projects = projectsResult.data ?? [];
  }

  const invoices = invoicesResult.data ?? [];
  const payments = paymentsResult.data ?? [];
  const expenses = expensesResult.data ?? [];
  const bankAccounts = bankResult.data ?? [];

  const invoicedQuarter: Money = new Map();
  const invoicedYear: Money = new Map();
  const outstanding: Money = new Map();
  const overdue: Money = new Map();
  let overdueCount = 0;
  const overdueRows: {
    id: string;
    invoice_number: string;
    client_id: string;
    balance_due: number;
    currency: string;
    due_date: string;
  }[] = [];

  for (const invoice of invoices) {
    const billable =
      invoice.status === "sent" ||
      invoice.status === "partial" ||
      invoice.status === "paid";
    if (billable) {
      if (invoice.issue_date >= quarterStart) {
        addMoney(invoicedQuarter, invoice.currency, invoice.total);
      }
      if (invoice.issue_date >= yearStart) {
        addMoney(invoicedYear, invoice.currency, invoice.total);
      }
    }
    if (
      invoice.status !== "draft" &&
      invoice.status !== "void" &&
      invoice.status !== "paid" &&
      invoice.balance_due > 0
    ) {
      addMoney(outstanding, invoice.currency, invoice.balance_due);
      if (invoice.due_date < today) {
        addMoney(overdue, invoice.currency, invoice.balance_due);
        overdueCount += 1;
        overdueRows.push({
          id: invoice.id,
          invoice_number: invoice.invoice_number,
          client_id: invoice.client_id,
          balance_due: invoice.balance_due,
          currency: invoice.currency,
          due_date: invoice.due_date,
        });
      }
    }
  }

  const invoicedMonth: Money = new Map();
  for (const invoice of invoices) {
    const billable =
      invoice.status === "sent" ||
      invoice.status === "partial" ||
      invoice.status === "paid";
    if (billable && invoice.issue_date >= monthStart) {
      addMoney(invoicedMonth, invoice.currency, invoice.total);
    }
  }

  const receivedMonth: Money = new Map();
  const receivedQuarter: Money = new Map();
  const receivedYear: Money = new Map();
  for (const payment of payments) {
    if (
      payment.status !== "active" ||
      (softDelete && payment.deleted_at !== null)
    ) {
      continue;
    }
    addMoney(receivedYear, payment.currency, payment.amount);
    if (payment.received_on >= quarterStart) {
      addMoney(receivedQuarter, payment.currency, payment.amount);
    }
    if (payment.received_on >= monthStart) {
      addMoney(receivedMonth, payment.currency, payment.amount);
    }
  }

  const spentMonth: Money = new Map();
  const spentYear: Money = new Map();
  for (const expense of expenses) {
    if (
      expense.status !== "active" ||
      (softDelete && expense.deleted_at !== null)
    ) {
      continue;
    }
    addMoney(spentYear, expense.currency, expense.amount);
    if (expense.expense_date >= monthStart) {
      addMoney(spentMonth, expense.currency, expense.amount);
    }
  }

  const cashByCurrency: Money = new Map();
  for (const account of bankAccounts) {
    addMoney(cashByCurrency, account.currency, account.current_balance);
  }

  const opportunities = opportunitiesResult.data ?? [];
  const openOpportunities = opportunities.filter(
    (o) => o.stage !== "won" && o.stage !== "lost"
  );
  const pipeline: Money = new Map();
  for (const opportunity of openOpportunities) {
    if (opportunity.expected_value !== null) {
      addMoney(pipeline, opportunity.currency, opportunity.expected_value);
    }
  }

  const contracts = contractsResult.data ?? [];
  const liveContracts = contracts.filter(
    (c) =>
      c.status === "signed" ||
      c.status === "active" ||
      c.status === "expiring" ||
      c.status === "renewed"
  );
  const contractValue: Money = new Map();
  const renewingContracts = contracts.filter(
    (c) =>
      (c.status === "active" || c.status === "expiring") &&
      c.renewal_date !== null &&
      c.renewal_date <= renewalHorizon
  );
  for (const contract of liveContracts) {
    if (contract.contract_value !== null) {
      addMoney(contractValue, contract.currency, contract.contract_value);
    }
  }

  const activeProjects = projects.filter(
    (p) => p.status === "active" || p.status === "planned"
  );
  const projectBudget = projectMetricsAvailable
    ? activeProjects.reduce((sum, p) => sum + (p.budget_total ?? 0), 0)
    : null;
  const projectCost = projectMetricsAvailable
    ? activeProjects.reduce((sum, p) => sum + (p.cost_incurred ?? 0), 0)
    : null;

  return {
    today,
    softDelete,
    failedSources,
    projectMetricsAvailable,
    invoices,
    invoicedMonth,
    invoicedQuarter,
    invoicedYear,
    receivedMonth,
    receivedQuarter,
    receivedYear,
    spentMonth,
    spentYear,
    outstanding,
    overdue,
    overdueCount,
    overdueRows: overdueRows
      .sort((a, b) => a.due_date.localeCompare(b.due_date))
      .slice(0, 8),
    cashByCurrency,
    bankAccounts,
    activeStaff: profilesResult.count ?? 0,
    openOpportunities: openOpportunities.length,
    pipeline,
    newLeadsThisMonth: leadsResult.count ?? 0,
    liveContracts: liveContracts.length,
    contractValue,
    renewingContracts,
    activeProjects: activeProjects.length,
    projectBudget,
    projectCost,
    openTickets: ticketsResult.count ?? 0,
    pendingLeave: leaveResult.count ?? 0,
    pendingApprovals: approvalsResult.count ?? 0,
    upcomingMeetings: meetingsResult.count ?? 0,
  };
}

export default async function ExecutiveDashboardPage() {
  await io();
  await requireAdminProfile();

  const data = await loadExecutiveData();
  const crmEnabled = isCrmEnabled();
  const phase4Enabled = isPhase4Enabled();
  const phase5Enabled = isPhase5Enabled();
  const hrLeaveEnabled = isHrLeaveEnabled();
  const approvalsEnabled = isApprovalsEnabled();
  const officeEnabled = isOfficeAdminEnabled();
  const sourceUnavailable = (source: string) =>
    data.failedSources.includes(source);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Executive"
        title="Business overview"
        description="Company-wide figures computed from live records. Amounts are grouped by currency and are never mixed. Each figure links to the records behind it."
      />

      {data.failedSources.length > 0 && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <p>
            Some dashboard data could not be loaded. Affected figures are
            marked unavailable; reload to try again.
          </p>
          <p className="mt-1 text-amber-800">
            Unavailable sources: {data.failedSources.join(", ")}.
          </p>
        </div>
      )}

      <section aria-label="Revenue and collections" className="space-y-3">
        <h2 className="text-lg font-semibold">Revenue &amp; collections</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Invoiced this month"
            href="/finance/invoices"
            entries={moneyEntries(data.invoicedMonth)}
            format={(cents, currency) => formatMoney(cents, currency)}
            empty="No invoices issued this month"
            unavailable={sourceUnavailable("invoices")}
          />
          <MetricCard
            label="Received this month"
            href="/finance/payments"
            entries={moneyEntries(data.receivedMonth)}
            format={(cents, currency) => formatMoney(cents, currency)}
            empty="No payments recorded this month"
            unavailable={sourceUnavailable("payments")}
          />
          <MetricCard
            label="Outstanding receivables"
            href="/finance/aging"
            entries={moneyEntries(data.outstanding)}
            format={(cents, currency) => formatMoney(cents, currency)}
            empty="No outstanding balances"
            unavailable={sourceUnavailable("invoices")}
          />
          <MetricCard
            label={
              sourceUnavailable("invoices")
                ? "Overdue"
                : `Overdue (${data.overdueCount})`
            }
            href="/finance/aging"
            entries={moneyEntries(data.overdue)}
            format={(cents, currency) => formatMoney(cents, currency)}
            empty="Nothing overdue"
            unavailable={sourceUnavailable("invoices")}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <MetricCard
            label="Invoiced this quarter"
            href="/finance/invoices"
            entries={moneyEntries(data.invoicedQuarter)}
            format={(cents, currency) => formatMoney(cents, currency)}
            empty="—"
            unavailable={sourceUnavailable("invoices")}
          />
          <MetricCard
            label="Invoiced this year"
            href="/finance/invoices"
            entries={moneyEntries(data.invoicedYear)}
            format={(cents, currency) => formatMoney(cents, currency)}
            empty="—"
            unavailable={sourceUnavailable("invoices")}
          />
          <MetricCard
            label="Received this year"
            href="/finance/payments"
            entries={moneyEntries(data.receivedYear)}
            format={(cents, currency) => formatMoney(cents, currency)}
            empty="—"
            unavailable={sourceUnavailable("payments")}
          />
        </div>
      </section>

      <section aria-label="Costs and cash" className="space-y-3">
        <h2 className="text-lg font-semibold">Costs &amp; cash</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Expenses this month"
            href="/finance/expenses"
            entries={moneyEntries(data.spentMonth)}
            format={(cents, currency) => formatMoney(cents, currency)}
            empty="No expenses this month"
            unavailable={sourceUnavailable("expenses")}
          />
          <MetricCard
            label="Expenses this year"
            href="/finance/expenses"
            entries={moneyEntries(data.spentYear)}
            format={(cents, currency) => formatMoney(cents, currency)}
            empty="No expenses this year"
            unavailable={sourceUnavailable("expenses")}
          />
          <MetricCard
            label="Cash across accounts"
            href="/finance/bank"
            entries={moneyEntries(data.cashByCurrency)}
            format={(cents, currency) => formatMoney(cents, currency)}
            empty="No bank accounts configured"
            unavailable={sourceUnavailable("bank accounts")}
          />
          <Card className="p-5">
            <h3 className="text-sm font-medium text-slate-600">
              Bank accounts
            </h3>
            <ul className="mt-3 space-y-1.5 text-sm">
              {sourceUnavailable("bank accounts") ? (
                <li className="text-amber-800">Unavailable.</li>
              ) : data.bankAccounts.map((account) => (
                <li
                  key={account.id}
                  className="flex items-center justify-between gap-3"
                >
                  <span className="truncate text-zinc-700">
                    {account.name}
                  </span>
                  <span className="tabular-nums text-zinc-900">
                    {formatMoney(
                      Math.round(account.current_balance * 100),
                      account.currency
                    )}
                  </span>
                </li>
              ))}
              {!sourceUnavailable("bank accounts") &&
                data.bankAccounts.length === 0 && (
                <li className="text-zinc-500">No active accounts.</li>
              )}
            </ul>
          </Card>
        </div>
      </section>

      {(crmEnabled || phase4Enabled) && (
        <section aria-label="Pipeline and delivery" className="space-y-3">
          <h2 className="text-lg font-semibold">Pipeline &amp; delivery</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {crmEnabled && (
              <>
                <MetricCard
                  label={
                    sourceUnavailable("opportunities")
                      ? "Open pipeline"
                      : `Open pipeline (${data.openOpportunities} deals)`
                  }
                  href="/admin/crm/opportunities"
                  entries={moneyEntries(data.pipeline)}
                  format={(cents, currency) => formatMoney(cents, currency)}
                  empty="No open opportunities"
                  unavailable={sourceUnavailable("opportunities")}
                />
                <MetricCard
                  label="New leads this month"
                  href="/admin/crm/leads"
                  entries={[]}
                  format={() => ""}
                  empty=""
                  value={data.newLeadsThisMonth.toLocaleString()}
                  unavailable={sourceUnavailable("leads")}
                />
                <MetricCard
                  label={
                    sourceUnavailable("contracts")
                      ? "Active contracts"
                      : `Active contracts (${data.liveContracts})`
                  }
                  href="/admin/crm/contracts"
                  entries={moneyEntries(data.contractValue)}
                  format={(cents, currency) => formatMoney(cents, currency)}
                  empty="No live contracts"
                  unavailable={sourceUnavailable("contracts")}
                />
              </>
            )}
            {phase4Enabled && (
              <Card className="p-5">
                <h3 className="text-sm font-medium text-slate-600">
                  {sourceUnavailable("projects")
                    ? "Projects"
                    : `Projects (${data.activeProjects} active)`}
                </h3>
                {sourceUnavailable("projects") ? (
                  <p className="mt-3 text-sm text-amber-800">Unavailable.</p>
                ) : (
                  <dl className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt className="text-zinc-600">Budgeted</dt>
                      <dd className="tabular-nums font-medium">
                        {data.projectMetricsAvailable
                          ? data.projectBudget?.toLocaleString()
                          : "Unavailable"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-zinc-600">Cost incurred</dt>
                      <dd className="tabular-nums font-medium">
                        {data.projectMetricsAvailable
                          ? data.projectCost?.toLocaleString()
                          : "Unavailable"}
                      </dd>
                    </div>
                  </dl>
                )}
                <Link
                  href="/admin/projects"
                  className="mt-3 inline-block text-sm font-medium text-blue-600 hover:underline"
                >
                  View projects
                </Link>
              </Card>
            )}
          </div>
        </section>
      )}

      <section aria-label="People and operations" className="space-y-3">
        <h2 className="text-lg font-semibold">People &amp; operations</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Active staff"
            href="/admin/staff"
            entries={[]}
            format={() => ""}
            empty=""
            value={data.activeStaff.toLocaleString()}
            unavailable={sourceUnavailable("staff profiles")}
          />
          {phase5Enabled && (
            <MetricCard
              label="Open support tickets"
              href="/admin/tickets"
              entries={[]}
              format={() => ""}
              empty=""
              value={data.openTickets.toLocaleString()}
              unavailable={sourceUnavailable("support tickets")}
            />
          )}
          {hrLeaveEnabled && (
            <MetricCard
              label="Pending leave requests"
              href="/admin/hr/leave"
              entries={[]}
              format={() => ""}
              empty=""
              value={data.pendingLeave.toLocaleString()}
              unavailable={sourceUnavailable("leave requests")}
            />
          )}
          {approvalsEnabled && (
            <MetricCard
              label="Pending approvals"
              href="/admin/approvals"
              entries={[]}
              format={() => ""}
              empty=""
              value={data.pendingApprovals.toLocaleString()}
              unavailable={sourceUnavailable("approvals")}
            />
          )}
          {officeEnabled && (
            <MetricCard
              label="Upcoming meetings"
              href="/admin/office"
              entries={[]}
              format={() => ""}
              empty=""
              value={data.upcomingMeetings.toLocaleString()}
              unavailable={sourceUnavailable("meetings")}
            />
          )}
        </div>
      </section>

      {(data.overdueRows.length > 0 ||
        data.renewingContracts.length > 0 ||
        data.pendingApprovals > 0) && (
        <section aria-label="Risks and attention" className="space-y-3">
          <h2 className="text-lg font-semibold">Needs attention</h2>
          <div className="grid gap-4 lg:grid-cols-3">
            {data.overdueRows.length > 0 && (
              <Card className="p-5">
                <h3 className="text-sm font-semibold text-zinc-900">
                  Overdue invoices
                </h3>
                <ul className="mt-3 space-y-2 text-sm">
                  {data.overdueRows.map((row) => (
                    <li
                      key={row.id}
                      className="flex items-center justify-between gap-3"
                    >
                      <Link
                        href="/finance/invoices"
                        className="truncate text-blue-600 hover:underline"
                      >
                        {row.invoice_number}
                      </Link>
                      <span className="shrink-0 tabular-nums text-zinc-700">
                        {formatMoney(
                          Math.round(row.balance_due * 100),
                          row.currency
                        )}{" "}
                        · due {row.due_date}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            {data.renewingContracts.length > 0 && (
              <Card className="p-5">
                <h3 className="text-sm font-semibold text-zinc-900">
                  Contracts renewing within 60 days
                </h3>
                <ul className="mt-3 space-y-2 text-sm">
                  {data.renewingContracts.map((contract) => (
                    <li
                      key={contract.id}
                      className="flex items-center justify-between gap-3"
                    >
                      <Link
                        href="/admin/crm/contracts"
                        className="truncate text-blue-600 hover:underline"
                      >
                        {contract.title}
                      </Link>
                      <span className="shrink-0 text-zinc-600">
                        {contract.renewal_date}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            {data.pendingApprovals > 0 && (
              <Card className="p-5">
                <h3 className="text-sm font-semibold text-zinc-900">
                  Pending approvals
                </h3>
                <p className="mt-2 text-sm text-zinc-600">
                  {data.pendingApprovals} request
                  {data.pendingApprovals === 1 ? "" : "s"} waiting for a
                  decision.
                </p>
                <Link
                  href="/admin/approvals"
                  className="mt-3 inline-block text-sm font-medium text-blue-600 hover:underline"
                >
                  Review approvals
                </Link>
              </Card>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

function MetricCard({
  label,
  href,
  entries,
  format,
  empty,
  value,
  unavailable = false,
}: {
  label: string;
  href: string;
  entries: [string, number][];
  format: (cents: number, currency: string) => string;
  empty: string;
  value?: string;
  unavailable?: boolean;
}) {
  return (
    <Link href={href} className="block">
      <Card className="h-full p-5 transition hover:border-zinc-400">
        <h3 className="text-sm font-medium text-slate-600">{label}</h3>
        {unavailable ? (
          <p className="mt-3 text-sm font-medium text-amber-800">
            Unavailable
          </p>
        ) : value !== undefined ? (
          <p className="mt-3 text-3xl font-semibold tracking-tight">
            {value}
          </p>
        ) : entries.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">{empty}</p>
        ) : (
          <ul className="mt-3 space-y-1">
            {entries.map(([currency, cents]) => (
              <li
                key={currency}
                className="text-lg font-semibold tabular-nums text-zinc-900"
              >
                {format(cents, currency)}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </Link>
  );
}
