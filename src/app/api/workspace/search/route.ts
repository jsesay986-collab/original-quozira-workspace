import {
  getActiveProfile,
  isStaffRole,
} from "@/lib/auth/guards";
import { isBankAccountsEnabled } from "@/lib/finance/bank-availability";
import { userHasFinanceAccess } from "@/lib/finance/access";
import { escapeLikePattern } from "@/lib/clients/data";
import { isCrmEnabled } from "@/lib/crm/availability";
import { isOfficeAdminEnabled } from "@/lib/office/availability";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import { isPhase5Enabled } from "@/lib/phase5/availability";
import { isPhase7Enabled } from "@/lib/phase7/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type SearchIcon =
  | "building"
  | "clipboard-check"
  | "folder"
  | "receipt"
  | "users"
  | "calendar"
  | "wallet";

type SearchResult = {
  id: string;
  label: string;
  detail: string;
  href: string;
  icon: SearchIcon;
};

const noStoreHeaders = { "cache-control": "no-store" };

function jsonResponse(body: unknown, status = 200) {
  return Response.json(body, { status, headers: noStoreHeaders });
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";

  if (query.length > 80) {
    return jsonResponse({ error: "Search text must be 80 characters or fewer." }, 400);
  }

  if (query.length < 2) {
    return jsonResponse({ results: [] });
  }

  const profile = await getActiveProfile();
  if (!profile || (!isStaffRole(profile.role) && profile.role !== "client")) {
    return jsonResponse({ error: "Sign in to search workspace records." }, 401);
  }

  const supabase = await createSupabaseServerClient();
  const isClient = profile.role === "client";
  const isStaff = isStaffRole(profile.role);
  const isAccountant = profile.role === "accountant";

  if (isStaff) {
    const { data: assurance, error } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error) throw error;
    if (assurance.currentLevel !== "aal2") {
      return jsonResponse({ error: "Complete multi-factor verification to search." }, 403);
    }
  }

  const financeAccess =
    isStaff && isPhase7Enabled()
      ? await userHasFinanceAccess(profile, "view")
      : false;
  const pattern = `%${escapeLikePattern(query)}%`;
  const results: SearchResult[] = [];

  const searches = await Promise.all([
    isStaff && !isAccountant
      ? supabase
          .from("clients")
          .select("id, company_name")
          .ilike("company_name", pattern)
          .order("company_name")
          .limit(3)
      : Promise.resolve({ data: [], error: null }),
    ((isStaff && !isAccountant) || isClient) && isPhase4Enabled()
      ? supabase
          .from("projects")
          .select("id, name, status")
          .ilike("name", pattern)
          .order("name")
          .limit(3)
      : Promise.resolve({ data: [], error: null }),
    ((isStaff && !isAccountant) || isClient) && isPhase5Enabled()
      ? supabase
          .from("tickets")
          .select("id, subject, status")
          .ilike("subject", pattern)
          .order("updated_at", { ascending: false })
          .limit(3)
      : Promise.resolve({ data: [], error: null }),
    ((isClient && isPhase7Enabled()) || financeAccess)
      ? supabase
          .from("invoices")
          .select("id, invoice_number, status")
          .ilike("invoice_number", pattern)
          .order("created_at", { ascending: false })
          .limit(3)
      : Promise.resolve({ data: [], error: null }),
    isStaff && !isAccountant && isCrmEnabled()
      ? supabase
          .from("crm_leads")
          .select("id, company_name, contact_name, status")
          .ilike("company_name", pattern)
          .order("company_name")
          .limit(3)
      : Promise.resolve({ data: [], error: null }),
    isStaff && !isAccountant && isOfficeAdminEnabled()
      ? supabase
          .from("office_meetings")
          .select("id, title, starts_at, location")
          .eq("status", "scheduled")
          .gte("starts_at", new Date().toISOString())
          .ilike("title", pattern)
          .order("starts_at")
          .limit(2)
      : Promise.resolve({ data: [], error: null }),
    financeAccess && isBankAccountsEnabled()
      ? supabase
          .from("bank_transactions")
          .select("id, description, transaction_date")
          .ilike("description", pattern)
          .order("transaction_date", { ascending: false })
          .limit(2)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const sourceNames = [
    "clients",
    "projects",
    "tickets",
    "invoices",
    "CRM leads",
    "meetings",
    "bank transactions",
  ];
  for (const [index, result] of searches.entries()) {
    if (result.error) {
      console.error("[workspace-search] Query failed", {
        source: sourceNames[index],
        code: result.error.code,
        message: result.error.message,
      });
      throw result.error;
    }
  }

  for (const client of searches[0].data ?? []) {
    results.push({
      id: client.id,
      label: client.company_name,
      detail: "Client",
      href: `/admin/clients/${client.id}`,
      icon: "users",
    });
  }

  for (const project of searches[1].data ?? []) {
    results.push({
      id: project.id,
      label: project.name,
      detail: `Project · ${project.status.replaceAll("_", " ")}`,
      href: isClient ? "/portal/projects" : `/admin/projects/${project.id}`,
      icon: "folder",
    });
  }

  for (const ticket of searches[2].data ?? []) {
    results.push({
      id: ticket.id,
      label: ticket.subject,
      detail: `Support ticket · ${ticket.status.replaceAll("_", " ")}`,
      href: isClient ? `/portal/tickets/${ticket.id}` : `/admin/tickets/${ticket.id}`,
      icon: "clipboard-check",
    });
  }

  for (const invoice of searches[3].data ?? []) {
    results.push({
      id: invoice.id,
      label: invoice.invoice_number,
      detail: `Invoice · ${invoice.status.replaceAll("_", " ")}`,
      href: isClient ? "/portal/invoices" : "/finance/invoices",
      icon: "receipt",
    });
  }

  for (const lead of searches[4].data ?? []) {
    results.push({
      id: lead.id,
      label: lead.company_name,
      detail: lead.contact_name
        ? `Lead · ${lead.contact_name} · ${lead.status.replaceAll("_", " ")}`
        : `Lead · ${lead.status.replaceAll("_", " ")}`,
      href: `/admin/crm/leads/${lead.id}`,
      icon: "building",
    });
  }

  for (const meeting of searches[5].data ?? []) {
    results.push({
      id: meeting.id,
      label: meeting.title,
      detail: meeting.location
        ? `Upcoming meeting · ${meeting.location}`
        : "Upcoming meeting",
      href: "/admin/office",
      icon: "calendar",
    });
  }

  for (const transaction of searches[6].data ?? []) {
    results.push({
      id: transaction.id,
      label: transaction.description,
      detail: `Bank transaction · ${transaction.transaction_date}`,
      href: "/finance/bank",
      icon: "wallet",
    });
  }

  return jsonResponse({ results: results.slice(0, 8) });
}
