import { notFound } from "next/navigation";
import { Card, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth/guards";
import { isConnectEnabled } from "@/lib/connect/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ConnectWidgetSetupForm } from "./widget-setup-form";

export const instant = false;

export const metadata = {
  title: "Website Widget | QUOZIRA Connect",
};

function getPublicAppUrl() {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (configuredUrl) {
    const url = new URL(configuredUrl);
    if (url.protocol !== "https:" && url.hostname !== "localhost") {
      throw new Error("NEXT_PUBLIC_APP_URL must use HTTPS outside localhost.");
    }
    return url.origin;
  }

  const productionUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (productionUrl) return `https://${productionUrl}`;
  if (process.env.NODE_ENV !== "production") return "http://localhost:3000";
  return "https://original-quozira-workspace.vercel.app";
}

export default async function ConnectWebsiteWidgetPage() {
  if (!isConnectEnabled()) notFound();

  await requireRole(["super_admin", "admin"]);
  const supabase = await createSupabaseServerClient();
  const { data: workspace, error: workspaceError } = await supabase
    .from("connect_workspaces")
    .select("id")
    .eq("is_internal", true)
    .eq("active", true)
    .maybeSingle();
  if (workspaceError) throw workspaceError;

  let widget: { id: string; public_id: string; active: boolean } | null = null;
  let domains: string[] = [];
  if (workspace) {
    const { data, error } = await supabase
      .from("connect_widgets")
      .select("id, public_id, active")
      .eq("workspace_id", workspace.id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    widget = data;

    if (widget) {
      const { data: domainRows, error: domainsError } = await supabase
        .from("connect_widget_domains")
        .select("domain")
        .eq("widget_id", widget.id)
        .eq("active", true)
        .order("domain", { ascending: true });
      if (domainsError) throw domainsError;
      domains = domainRows.map((row) => row.domain);
    }
  }

  const snippet = widget
    ? `<script src="${getPublicAppUrl()}/connect/widget.js?v=20261225-scrollfix" data-widget-id="${widget.public_id}" defer></script>`
    : null;

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="QUOZIRA Connect"
        title="Website chat widget"
        description="Approve your website domains, then add the generated script to your website to let visitors chat with your team."
      />

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">Approved domains</h2>
        <ConnectWidgetSetupForm
          domains={
            domains.length > 0
              ? domains.join(", ")
              : "quozira.com, www.quozira.com"
          }
        />
      </Card>

      {widget && (
        <Card className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Install the chat button</h2>
            <p className="mt-1 text-sm leading-6 text-[var(--brand-muted)]">
              Copy this code into the website&apos;s global footer or just before
              its closing <code>&lt;/body&gt;</code> tag.
            </p>
          </div>
          <pre className="overflow-x-auto rounded-lg bg-slate-950 p-4 text-sm text-slate-100">
            <code>{snippet}</code>
          </pre>
          {!widget.active && (
            <p className="text-sm font-medium text-amber-800">
              The widget is not active yet. Save at least one approved domain
              above.
            </p>
          )}
          {widget.active && domains.length === 0 && (
            <p className="text-sm font-medium text-amber-800">
              Add at least one approved domain before installing this code.
            </p>
          )}
          <p className="text-sm leading-6 text-[var(--brand-muted)]">
            New visitor messages will appear in the{" "}
            <a className="font-semibold underline" href="/admin/connect/inbox">
              Live Inbox
            </a>
            . Replies from your team will appear in the website chat.
          </p>
        </Card>
      )}
    </div>
  );
}
