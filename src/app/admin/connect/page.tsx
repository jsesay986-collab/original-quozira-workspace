import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, PageHeader } from "@/components/ui";
import { requireStaffProfile } from "@/lib/auth/guards";
import { isConnectEnabled } from "@/lib/connect/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const instant = false;

export const metadata = {
  title: "QUOZIRA Connect | Quozira Workspace",
};

export default async function ConnectOverviewPage() {
  if (!isConnectEnabled()) notFound();

  const profile = await requireStaffProfile();
  const supabase = await createSupabaseServerClient();
  const [workspaces, total, waiting, active, resolved, aiHandled] =
    await Promise.all([
      supabase
        .from("connect_workspaces")
        .select("id", { count: "exact", head: true })
        .eq("active", true),
      supabase
        .from("connect_conversations")
        .select("id", { count: "exact", head: true }),
      supabase
        .from("connect_conversations")
        .select("id", { count: "exact", head: true })
        .eq("status", "waiting"),
      supabase
        .from("connect_conversations")
        .select("id", { count: "exact", head: true })
        .in("status", ["open", "pending"]),
      supabase
        .from("connect_conversations")
        .select("id", { count: "exact", head: true })
        .eq("status", "resolved"),
      supabase
        .from("connect_conversations")
        .select("id", { count: "exact", head: true })
        .in("ai_mode", ["ai_only", "ai_first"]),
    ]);

  for (const result of [workspaces, total, waiting, active, resolved, aiHandled]) {
    if (result.error) throw result.error;
    if (result.count === null) {
      throw new Error("Supabase returned no count for the Connect overview.");
    }
  }

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Customer communications"
        title="QUOZIRA Connect"
        description="A tenant-scoped workspace for website conversations and support operations."
        actions={
          <div className="flex flex-wrap gap-2">
            {(profile.role === "super_admin" || profile.role === "admin") && (
              <Link
                className="inline-flex min-h-11 items-center rounded-lg border border-[var(--brand-border)] px-4 text-sm font-semibold transition-colors hover:bg-[var(--brand-surface)]"
                href="/admin/connect/widget"
              >
                Website widget
              </Link>
            )}
            <Link
              className="inline-flex min-h-11 items-center rounded-lg bg-[var(--brand-blue)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-blue-hover)]"
              href="/admin/connect/inbox"
            >
              Open live inbox
            </Link>
          </div>
        }
      />

      <section
        aria-label="Connect conversation statistics"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
      >
        <MetricCard label="Active client workspaces" value={workspaces.count} />
        <MetricCard label="Total conversations" value={total.count} />
        <MetricCard label="Waiting for an agent" value={waiting.count} />
        <MetricCard label="Open or pending" value={active.count} />
        <MetricCard label="Resolved" value={resolved.count} />
        <MetricCard label="AI-enabled mode" value={aiHandled.count} />
      </section>

      <Card className="space-y-3">
        <h2 className="font-semibold">Core inbox foundation</h2>
        <p className="text-sm leading-6 text-[var(--brand-muted)]">
          Conversation access is scoped to the agent&apos;s assigned Connect
          workspaces. Website chat is available after an administrator configures
          an approved domain and installs the widget. AI responses and additional
          channels are not enabled.
        </p>
      </Card>
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: number | null }) {
  return (
    <Card>
      <p className="text-sm font-medium text-[var(--brand-muted)]">{label}</p>
      <p className="mt-2 text-3xl font-semibold tabular-nums">
        {(value ?? 0).toLocaleString()}
      </p>
    </Card>
  );
}
