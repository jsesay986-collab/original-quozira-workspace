import "server-only";

import { io } from "next/cache";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import { isPhase5Enabled } from "@/lib/phase5/availability";
import { isPhase7Enabled } from "@/lib/phase7/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function getAdminDashboardSummary() {
  const supabase = await createSupabaseServerClient();
  await io();
  const sevenDaysAgo = new Date(
    Date.now() - 7 * 24 * 60 * 60 * 1000
  ).toISOString();

  const [
    activeProfiles,
    invitedProfiles,
    recentAuditEvents,
    clientCompanies,
  ] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("status", "active"),
      supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("status", "invited"),
      supabase
        .from("audit_logs")
        .select("id, actor_id, action, entity_type, entity_id, created_at", {
          count: "exact",
        })
        .gte("created_at", sevenDaysAgo)
        .order("created_at", { ascending: false })
        .limit(6),
      supabase
        .from("clients")
        .select("id", { count: "exact", head: true }),
    ]);

  if (activeProfiles.error) {
    throw activeProfiles.error;
  }

  if (invitedProfiles.error) {
    throw invitedProfiles.error;
  }

  if (recentAuditEvents.error) {
    throw recentAuditEvents.error;
  }

  if (clientCompanies.error) {
    throw clientCompanies.error;
  }

  if (
    activeProfiles.count === null ||
    invitedProfiles.count === null ||
    recentAuditEvents.count === null ||
    clientCompanies.count === null
  ) {
    throw new Error("Supabase returned no count for the admin dashboard.");
  }

  let activeProjects: number | null = null;
  if (isPhase4Enabled()) {
    const result = await supabase
      .from("projects")
      .select("id", { count: "exact", head: true })
      .eq("status", "active");

    if (result.error) {
      throw result.error;
    } else {
      if (result.count === null) {
        throw new Error("Supabase returned no project count for the admin dashboard.");
      }
      activeProjects = result.count;
    }
  }

  let openTickets: number | null = null;
  if (isPhase5Enabled()) {
    const result = await supabase
      .from("tickets")
      .select("id", { count: "exact", head: true })
      .in("status", ["open", "in_progress", "waiting_on_client"]);

    if (result.error) {
      throw result.error;
    }
    if (result.count === null) {
      throw new Error("Supabase returned no ticket count for the admin dashboard.");
    }
    openTickets = result.count;
  }

  let unpaidInvoices: number | null = null;
  if (isPhase7Enabled()) {
    const result = await supabase
      .from("invoices")
      .select("id,status,balance_due")
      .in("status", ["sent", "partial"])
      .gt("balance_due", 0);

    if (result.error) {
      throw result.error;
    }
    if (result.data === null) {
      throw new Error("Supabase returned no invoice rows for the admin dashboard.");
    }
    unpaidInvoices = result.data.length;
  }

  return {
    activeProfiles: activeProfiles.count,
    invitedProfiles: invitedProfiles.count,
    recentAuditEvents: recentAuditEvents.count,
    recentAuditActivity: recentAuditEvents.data,
    clientCompanies: clientCompanies.count,
    activeProjects,
    openTickets,
    unpaidInvoices,
  };
}
