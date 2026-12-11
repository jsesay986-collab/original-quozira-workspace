import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireClientProfile } from "@/lib/auth/guards";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import {
  isPhase5Enabled,
  isChatMessagesEnabled,
} from "@/lib/phase5/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, PageHeader } from "@/components/ui";
import { areProfileFeaturesEnabled } from "@/lib/profiles/availability";
import { AssignedStaff } from "./assigned-staff";

export const instant = false;

export const metadata = {
  title: "Client Portal | Quozira Workspace",
};

export default function ClientPortalPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Loading client overview...</p>}>
      <ClientPortalContent />
    </Suspense>
  );
}

async function ClientPortalContent() {
  await io();
  const profile = await requireClientProfile();
  const supabase = await createSupabaseServerClient();
  const { data: membership, error: membershipError } = await supabase
    .from("client_users")
    .select("client_id")
    .eq("user_id", profile.id)
    .maybeSingle();

  if (membershipError) {
    throw membershipError;
  }

  if (!membership) {
    notFound();
  }

  const { data: company, error: companyError } = await supabase
    .from("clients")
    .select("id, company_name")
    .eq("id", membership.client_id)
    .maybeSingle();

  if (companyError) {
    throw companyError;
  }

  if (!company) {
    notFound();
  }

  let phase4Metrics: {
    activeServices: number;
    activeProjects: number;
    upcomingClientVisibleTasks: number;
    openWorkRequests: number;
  } | null = null;
  let openTickets: number | null = null;

  if (isPhase5Enabled()) {
    await io();
    const ticketsResult = await supabase
      .from("tickets")
      .select("id", { count: "exact", head: true })
      .in("status", ["open", "in_progress", "waiting_on_client"]);

    if (ticketsResult.error) throw ticketsResult.error;
    if (ticketsResult.count === null) {
      throw new Error("Supabase returned no ticket count for the client portal.");
    }
    openTickets = ticketsResult.count;
  }

  if (isPhase4Enabled()) {
    await io();
    const currentMonth = new Date().toISOString().slice(0, 7);
    const today = new Date().toISOString().slice(0, 10);
    const [
      usageResult,
      projectsResult,
      tasksResult,
      workRequestsResult,
    ] = await Promise.all([
      supabase.rpc("client_monthly_service_usage", {
        target_month: `${currentMonth}-01`,
      }),
      supabase
        .from("projects")
        .select("id", { count: "exact", head: false })
        .eq("status", "active"),
      supabase
        .from("tasks")
        .select("id", { count: "exact", head: true })
        .eq("client_visible", true)
        .neq("status", "done")
        .gte("due_date", today),
      supabase
        .from("work_requests")
        .select("id", { count: "exact", head: true })
        .in("status", ["new", "reviewing"]),
    ]);

    if (usageResult.error) throw usageResult.error;
    if (projectsResult.error) throw projectsResult.error;
    if (tasksResult.error) throw tasksResult.error;
    if (workRequestsResult.error) throw workRequestsResult.error;

    if (
      usageResult.data === null ||
      projectsResult.data === null ||
      tasksResult.count === null ||
      workRequestsResult.count === null
    ) {
      throw new Error("Supabase returned no count for the portal overview.");
    }

    phase4Metrics = {
      activeServices: usageResult.data.length,
      activeProjects: projectsResult.data.length,
      upcomingClientVisibleTasks: tasksResult.count,
      openWorkRequests: workRequestsResult.count,
    };
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Client overview"
        title={`Welcome, ${company.company_name}`}
        description="Your workspace information is limited to your company."
      />

      <section
        aria-label="Your workspace summary"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"
      >
        <PortalMetric
          label="Active service agreements"
          value={phase4Metrics?.activeServices.toLocaleString() ?? null}
        />
        <PortalMetric
          label="Active projects"
          value={phase4Metrics?.activeProjects.toLocaleString() ?? null}
        />
        <PortalMetric
          label="Upcoming client-visible tasks"
          value={phase4Metrics?.upcomingClientVisibleTasks.toLocaleString() ?? null}
        />
        <PortalMetric
          label="Open work requests"
          value={phase4Metrics?.openWorkRequests.toLocaleString() ?? null}
        />
        {isPhase5Enabled() && (
          <PortalMetric
            label="Open support tickets"
            value={openTickets?.toLocaleString() ?? null}
          />
        )}
      </section>

      {isPhase5Enabled() && (
        <Card className="p-6">
          <h2 className="text-lg font-semibold">Support</h2>
          <p className="mt-2 text-sm leading-6 text-zinc-600">
            Submit a support ticket and follow replies and status updates.
          </p>
          <Link
            className="mt-5 inline-flex min-h-11 items-center rounded-lg border border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            href="/portal/tickets"
          >
            View support tickets
          </Link>
        </Card>
      )}

      {isChatMessagesEnabled() && (
        <Card className="p-6">
          <h2 className="text-lg font-semibold">Website chat</h2>
          <p className="mt-2 text-sm leading-6 text-zinc-600">
            Continue a conversation from the Quozira website chat using your
            confirmed account email.
          </p>
          <Link
            className="mt-5 inline-flex min-h-11 items-center rounded-lg border border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            href="/portal/messages"
          >
            View messages
          </Link>
        </Card>
      )}

      {areProfileFeaturesEnabled() && <AssignedStaff clientId={company.id} />}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card
          className="p-6"
        >
          <h2 className="text-lg font-semibold" id="portal-account-title">
            Your account
          </h2>
          <p className="mt-2 text-sm leading-6 text-zinc-600">
            Review or update your contact details and security settings.
          </p>
          <Link
            className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            href="/portal/account"
          >
            Manage account
          </Link>
        </Card>
        <Card
          className="p-6"
        >
          <h2
            className="mt-2 text-lg font-semibold"
            id="portal-services-title"
          >
            My Services
          </h2>
          <p className="mt-2 text-sm leading-6 text-zinc-600">
            Review active services and monthly hours used by your company.
          </p>
          <Link
            className="mt-5 inline-flex min-h-11 items-center rounded-lg border border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            href="/portal/services"
          >
            View services
          </Link>
        </Card>
        <Card className="p-6">
          <h2 className="mt-2 text-lg font-semibold">My Projects</h2>
          <p className="mt-2 text-sm leading-6 text-zinc-600">
            See project progress and the tasks shared with your company.
          </p>
          <Link
            className="mt-5 inline-flex min-h-11 items-center rounded-lg border border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            href="/portal/projects"
          >
            View projects
          </Link>
        </Card>
        <Card className="p-6">
          <h2 className="mt-2 text-lg font-semibold">Work Requests</h2>
          <p className="mt-2 text-sm leading-6 text-zinc-600">
            Ask your Quozira team for help and follow your request status.
          </p>
          <Link
            className="mt-5 inline-flex min-h-11 items-center rounded-lg border border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            href="/portal/work-requests"
          >
            View requests
          </Link>
        </Card>
      </section>
    </div>
  );
}

function PortalMetric({
  label,
  value,
}: {
  label: string;
  value: string | null;
}) {
  return (
    <Card className="p-5">
      <h2 className="text-sm font-medium text-slate-600">{label}</h2>
      <p className="mt-3 text-3xl font-semibold tracking-tight">
        {value ?? "Not available"}
      </p>
      {value === null && (
        <p className="mt-1 text-xs text-slate-500">
          Phase 4 is not enabled for this workspace.
        </p>
      )}
    </Card>
  );
}
