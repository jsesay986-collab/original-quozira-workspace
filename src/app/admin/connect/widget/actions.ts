"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { isConnectEnabled } from "@/lib/connect/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ConnectWidgetActionState = {
  message?: string;
  success?: boolean;
};

const domainsSchema = z.string().trim().min(1).max(2000);

function parseDomains(value: string): string[] | null {
  const entries = value.split(",").map((entry) => entry.trim());
  if (entries.length > 10 || entries.some((entry) => entry.length === 0)) {
    return null;
  }

  const domains = new Set<string>();
  for (const entry of entries) {
    let url: URL;
    try {
      url = new URL(entry.includes("://") ? entry : `https://${entry}`);
    } catch {
      return null;
    }

    if (
      (url.protocol !== "https:" &&
        !(url.protocol === "http:" && url.hostname === "localhost")) ||
      url.username ||
      url.password ||
      url.port ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      return null;
    }

    const domain = url.hostname.toLowerCase();
    const labels = domain.split(".");
    if (
      domain.length > 253 ||
      (domain !== "localhost" && labels.length < 2) ||
      labels.some(
        (label) =>
          label.length < 1 ||
          label.length > 63 ||
          !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)
      )
    ) {
      return null;
    }
    domains.add(domain);
  }

  return [...domains];
}

function actionError(
  label: string,
  error: { code?: string; message: string }
): ConnectWidgetActionState {
  console.error(`[connect] ${label} failed`, {
    code: error.code,
    message: error.message,
  });
  return { message: `${label} failed. Please try again.` };
}

export async function configureConnectWebsiteWidget(
  _previousState: ConnectWidgetActionState,
  formData: FormData
): Promise<ConnectWidgetActionState> {
  if (!isConnectEnabled()) {
    return { message: "QUOZIRA Connect is not enabled." };
  }

  const profile = await requireRole(["super_admin", "admin"]);
  const parsed = domainsSchema.safeParse(formData.get("domains"));
  if (!parsed.success) {
    return { message: "Enter one or more approved website domains." };
  }
  const domains = parseDomains(parsed.data);
  if (!domains) {
    return {
      message:
        "Use exact hostnames separated by commas, such as quozira.com, www.quozira.com. Do not include paths or ports.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: workspace, error: workspaceError } = await supabase
    .from("connect_workspaces")
    .select("id")
    .eq("is_internal", true)
    .eq("active", true)
    .maybeSingle();
  if (workspaceError) return actionError("Finding the Connect workspace", workspaceError);
  if (!workspace) {
    return {
      message: "The internal Connect workspace is not available. Contact an administrator.",
    };
  }

  const { data: existingWidget, error: widgetLookupError } = await supabase
    .from("connect_widgets")
    .select("id")
    .eq("workspace_id", workspace.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (widgetLookupError) {
    return actionError("Loading the website widget", widgetLookupError);
  }

  let widgetId = existingWidget?.id;
  if (!widgetId) {
    const { data: createdWidget, error: createError } = await supabase
      .from("connect_widgets")
      .insert({
        workspace_id: workspace.id,
        name: "Quozira Website Chat",
        active: false,
        created_by: profile.id,
      })
      .select("id")
      .single();
    if (createError) return actionError("Creating the website widget", createError);
    widgetId = createdWidget.id;
  }

  const { data: existingDomains, error: domainsLookupError } = await supabase
    .from("connect_widget_domains")
    .select("id, domain, active")
    .eq("widget_id", widgetId);
  if (domainsLookupError) {
    return actionError("Loading approved website domains", domainsLookupError);
  }

  for (const existingDomain of existingDomains) {
    if (!existingDomain.active || domains.includes(existingDomain.domain)) {
      continue;
    }
    const { error } = await supabase
      .from("connect_widget_domains")
      .update({ active: false })
      .eq("id", existingDomain.id);
    if (error) return actionError("Removing an approved website domain", error);
  }

  for (const domain of domains) {
    const existingDomain = existingDomains.find((row) => row.domain === domain);
    if (existingDomain) {
      if (!existingDomain.active) {
        const { error } = await supabase
          .from("connect_widget_domains")
          .update({ active: true })
          .eq("id", existingDomain.id);
        if (error) return actionError("Activating a website domain", error);
      }
      continue;
    }

    const { error } = await supabase.from("connect_widget_domains").insert({
      workspace_id: workspace.id,
      widget_id: widgetId,
      domain,
      active: true,
    });
    if (error) return actionError("Saving an approved website domain", error);
  }

  const { error: activateError } = await supabase
    .from("connect_widgets")
    .update({ active: true })
    .eq("id", widgetId);
  if (activateError) return actionError("Activating the website widget", activateError);

  revalidatePath("/admin/connect");
  revalidatePath("/admin/connect/widget");
  return {
    message: "Website chat is ready. Install the embed code on your website.",
    success: true,
  };
}
