import { Suspense, type ReactNode } from "react";
import { io } from "next/cache";
import {
  AppShell,
  type AppNavGroup,
  type AppNavItem,
} from "@/components/app-shell";
import { requireFinanceAccess, userHasFinanceAccess } from "@/lib/finance/access";
import { consumeMobilePinLoginBypass } from "@/lib/mobile/auth-session";
import { isBankAccountsEnabled } from "@/lib/finance/bank-availability";
import { isLedgerEnabled } from "@/lib/finance/ledger-availability";
import { isPhase6Enabled } from "@/lib/phase6/availability";
import { isPhase7Enabled } from "@/lib/phase7/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { signOutWorkspaceUser } from "@/app/admin/actions";

export default function FinanceLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12">
          <p className="text-sm text-zinc-600">Checking finance access...</p>
        </main>
      }
    >
      <FinanceWorkspace>{children}</FinanceWorkspace>
    </Suspense>
  );
}

async function FinanceWorkspace({ children }: { children: ReactNode }) {
  await io();
  const { profile } = await requireFinanceAccess("view");
  const canEdit = await userHasFinanceAccess(profile, "full");
  const phase7Enabled = isPhase7Enabled();
  const phase6Enabled = isPhase6Enabled();
  const supabase = await createSupabaseServerClient();
  const freshlyAuthenticatedMobileSession =
    await consumeMobilePinLoginBypass();
  const { data: account } = await supabase
    .from("profiles")
    .select("full_name,email,job_title,avatar_path")
    .eq("id", profile.id)
    .maybeSingle();
  const canManageWorkspace =
    profile.role === "super_admin" || profile.role === "admin";

  const overviewItems: AppNavItem[] =
    profile.role !== "accountant"
      ? [
          {
            href: "/admin",
            label: "Overview",
            icon: "dashboard",
            exact: true,
          },
        ]
      : [];
  const financeItems: AppNavItem[] = [
    { href: "/finance", label: "Dashboard", icon: "bar-chart", exact: true },
    { href: "/finance/payments", label: "Payments", icon: "credit-card" },
    { href: "/finance/expenses", label: "Expenses", icon: "receipt" },
    { href: "/finance/categories", label: "Categories", icon: "tags" },
    { href: "/finance/budgets", label: "Budgets", icon: "bar-chart" },
    { href: "/finance/reports", label: "Reports", icon: "scroll" },
  ];
  if (phase6Enabled && profile.role !== "accountant") {
    financeItems.push({
      href: "/admin/email",
      label: "Email",
      icon: "mail",
    });
  }
  if (phase7Enabled) {
    financeItems.push(
      { href: "/finance/quotations", label: "Quotations", icon: "receipt" },
      { href: "/finance/invoices", label: "Invoices", icon: "wallet" }
    );
  }
  if (isBankAccountsEnabled()) {
    financeItems.push(
      { href: "/finance/bank", label: "Bank accounts", icon: "wallet" },
      { href: "/finance/aging", label: "Receivables aging", icon: "bar-chart" }
    );
  }
  if (isLedgerEnabled()) {
    financeItems.push({
      href: "/finance/ledger",
      label: "General ledger",
      icon: "scroll",
    });
  }
  if (canEdit) {
    financeItems.push({
      href: "/finance/export",
      label: "CSV export",
      icon: "wallet",
    });
  }

  const navGroups: AppNavGroup[] = [
    {
      items: overviewItems,
    },
    {
      label: "Finance",
      items: financeItems,
    },
  ];

  if (canManageWorkspace) {
    navGroups.push({
      label: "Administration",
      items: [
        { href: "/admin/settings", label: "Settings", icon: "settings" },
        { href: "/admin/audit-logs", label: "Audit log", icon: "scroll" },
      ],
    });
  }

  return (
    <AppShell
      accountAvatarPath={account?.avatar_path}
      accountLabel={
        canEdit
          ? `${profile.role.replace("_", " ")} · Full finance`
          : `${profile.role.replace("_", " ")} · View finance`
      }
      accountName={
        account?.full_name?.trim() ||
        account?.email ||
        "Workspace account"
      }
      accountPosition={account?.job_title}
      accountProfileId={profile.id}
      freshlyAuthenticatedMobileSession={freshlyAuthenticatedMobileSession}
      brandHref="/finance"
      navGroups={navGroups}
      settingsHref={canManageWorkspace ? "/admin/settings" : undefined}
      signOutAction={signOutWorkspaceUser}
      variant="admin"
    >
      {children}
    </AppShell>
  );
}
