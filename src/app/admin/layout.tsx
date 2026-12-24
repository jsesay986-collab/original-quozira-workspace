import { Suspense, type ReactNode } from "react";
import { io } from "next/cache";
import {
  AppShell,
  type AppNavGroup,
  type AppNavItem,
} from "@/components/app-shell";
import { requireStaffProfile } from "@/lib/auth/guards";
import { consumeMobilePinLoginBypass } from "@/lib/mobile/auth-session";
import { userHasFinanceAccess } from "@/lib/finance/access";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import {
  isChatMessagesEnabled,
  isPhase5Enabled,
} from "@/lib/phase5/availability";
import { isPhase8Enabled } from "@/lib/phase8/availability";
import { isPhase6Enabled } from "@/lib/phase6/availability";
import { isDepartmentsEnabled } from "@/lib/departments/availability";
import { isCrmEnabled } from "@/lib/crm/availability";
import { isHrLeaveEnabled } from "@/lib/hr/leave-availability";
import { isApprovalsEnabled } from "@/lib/approvals/availability";
import { isHrLifecycleEnabled } from "@/lib/hr/lifecycle-availability";
import { isOfficeAdminEnabled } from "@/lib/office/availability";
import { isPurchasingEnabled } from "@/lib/purchasing/availability";
import { isConnectEnabled } from "@/lib/connect/availability";
import { ConnectDesktopAlerts } from "@/app/admin/connect/desktop-alerts";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { signOutWorkspaceUser } from "./actions";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12">
          <p className="text-sm text-zinc-600">Checking staff access...</p>
        </main>
      }
    >
      <AdminWorkspace>{children}</AdminWorkspace>
    </Suspense>
  );
}

async function AdminWorkspace({ children }: { children: ReactNode }) {
  await io();
  const profile = await requireStaffProfile();
  const canViewFinance = await userHasFinanceAccess(profile);
  const phase4Enabled = isPhase4Enabled();
  const phase5Enabled = isPhase5Enabled();
  const phase8Enabled = isPhase8Enabled();
  const phase6Enabled = isPhase6Enabled();
  const supabase = await createSupabaseServerClient();
  const freshlyAuthenticatedMobileSession =
    await consumeMobilePinLoginBypass();
  const { data: account } = await supabase
    .from("profiles")
    .select("full_name,email,job_title,avatar_path")
    .eq("id", profile.id)
    .maybeSingle();
  let unreadCount = 0;
  if (phase6Enabled) {
    const unreadResult = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("recipient_id", profile.id)
      .is("read_at", null);
    if (!unreadResult.error) {
      unreadCount = unreadResult.count ?? 0;
    }
  }

  const canManageWorkspace =
    profile.role === "super_admin" || profile.role === "admin";
  const navGroups: AppNavGroup[] = [
    {
      items: [
        {
          href: "/admin",
          label: "Overview",
          icon: "dashboard",
          exact: true,
        },
        { href: "/admin/clients", label: "Clients", icon: "users" },
        { href: "/admin/handbook", label: "Staff handbook", icon: "clipboard" },
      ],
    },
  ];

  if (canManageWorkspace) {
    navGroups[0].items.splice(1, 0, {
      href: "/admin/executive",
      label: "Executive",
      icon: "bar-chart",
    });
  }

  if (phase6Enabled) {
    navGroups[0].items.push({
      href: "/admin/email",
      label: "Email",
      icon: "mail",
    });
  }

  if (canViewFinance) {
    navGroups.push({
      label: "Finance",
      items: [
        { href: "/finance", label: "Dashboard", icon: "bar-chart", exact: true },
        { href: "/finance/payments", label: "Payments", icon: "credit-card" },
        { href: "/finance/expenses", label: "Expenses", icon: "receipt" },
        { href: "/finance/categories", label: "Categories", icon: "tags" },
        { href: "/finance/export", label: "CSV export", icon: "wallet" },
      ],
    });
  }

  if (phase4Enabled) {
    const phase4Items: AppNavItem[] = [];
    if (
      profile.role === "super_admin" ||
      profile.role === "admin" ||
      profile.role === "manager" ||
      profile.role === "employee"
    ) {
      phase4Items.push({
        href: "/admin/projects",
        label: "Projects",
        icon: "folder",
      });
      phase4Items.push({
        href: "/admin/time-entries",
        label: "Time entries",
        icon: "clock",
      });
    }
    if (
      profile.role === "super_admin" ||
      profile.role === "admin" ||
      profile.role === "manager"
    ) {
      phase4Items.push({
        href: "/admin/work-requests",
        label: "Work requests",
        icon: "clipboard-check",
      });
    }
    if (canManageWorkspace) {
      phase4Items.push({
        href: "/admin/services",
        label: "Services",
        icon: "building",
      });
      phase4Items.push({
        href: "/admin/subscriptions",
        label: "Subscriptions",
        icon: "activity",
      });
    }
    if (phase4Items.length > 0) {
      navGroups.push({ label: "Workspace work", items: phase4Items });
    }
  }

  if (
    phase5Enabled &&
    ["super_admin", "admin", "manager", "employee"].includes(profile.role)
  ) {
    const supportItems: AppNavItem[] = [
      {
        href: "/admin/tickets",
        label: "Support tickets",
        icon: "clipboard-check",
      },
    ];
    if (canManageWorkspace && isChatMessagesEnabled()) {
      supportItems.push({
        href: "/admin/chat",
        label: "Website chat",
        icon: "briefcase",
      });
    }
    navGroups.push({
      label: "Support",
      items: supportItems,
    });
  }

  if (
    isConnectEnabled() &&
    ["super_admin", "admin", "manager", "employee"].includes(profile.role)
  ) {
    navGroups.push({
      label: "QUOZIRA Connect",
      items: [
        { href: "/admin/connect", label: "Overview", icon: "dashboard", exact: true },
        { href: "/admin/connect/inbox", label: "Live Inbox", icon: "activity" },
        ...(canManageWorkspace
          ? [
              {
                href: "/admin/connect/widget",
                label: "Website widget",
                icon: "settings" as const,
              },
              {
                href: "/admin/connect/teams",
                label: "Teams & access",
                icon: "users" as const,
              },
            ]
          : []),
      ],
    });
  }

  if (phase8Enabled) {
    const documentItems: AppNavItem[] = [
      { href: "/admin/documents", label: "Documents", icon: "building" },
    ];
    if (canManageWorkspace) {
      documentItems.push({
        href: "/admin/reports",
        label: "Reports",
        icon: "bar-chart",
      });
    }
    navGroups.push({ label: "Documents & reports", items: documentItems });
  }

  if (isCrmEnabled()) {
    navGroups.push({
      label: "Sales",
      items: [
        { href: "/admin/crm", label: "CRM", icon: "briefcase", exact: true },
        { href: "/admin/crm/leads", label: "Leads", icon: "users" },
        {
          href: "/admin/crm/opportunities",
          label: "Opportunities",
          icon: "activity",
        },
        {
          href: "/admin/crm/contracts",
          label: "Contracts",
          icon: "scroll",
        },
      ],
    });
  }

  const workforceItems: AppNavItem[] = [];
  if (isHrLeaveEnabled()) {
    workforceItems.push({
      href: "/admin/hr/leave",
      label: "Leave",
      icon: "clock",
    });
  }
  if (isHrLifecycleEnabled()) {
    workforceItems.push(
      {
        href: "/admin/hr/recruiting",
        label: "Recruiting",
        icon: "users",
      },
      {
        href: "/admin/hr/onboarding",
        label: "Onboarding",
        icon: "clipboard",
      },
      {
        href: "/admin/hr/contracts",
        label: "Contracts",
        icon: "scroll",
      },
      {
        href: "/admin/hr/reviews",
        label: "Reviews",
        icon: "bar-chart",
      }
    );
  }
  if (isApprovalsEnabled()) {
    workforceItems.push({
      href: "/admin/approvals",
      label: "Approvals",
      icon: "clipboard-check",
    });
  }
  if (isOfficeAdminEnabled()) {
    workforceItems.push(
      {
        href: "/admin/office",
        label: "Meetings",
        icon: "calendar",
      },
      {
        href: "/admin/office/assets",
        label: "Assets",
        icon: "briefcase",
      },
      {
        href: "/admin/office/policies",
        label: "Policies",
        icon: "scroll",
      }
    );
  }
  if (workforceItems.length > 0) {
    navGroups.push({ label: "Workforce", items: workforceItems });
  }

  if (isPurchasingEnabled()) {
    navGroups.push({
      label: "Purchasing",
      items: [
        {
          href: "/admin/purchasing",
          label: "Requests",
          icon: "clipboard",
          exact: true,
        },
        {
          href: "/admin/purchasing/bills",
          label: "Bills & payments",
          icon: "receipt",
        },
        {
          href: "/admin/purchasing/suppliers",
          label: "Suppliers",
          icon: "users",
        },
      ],
    });
  }

  if (isDepartmentsEnabled() && canManageWorkspace) {
    navGroups.push({
      label: "Desk",
      items: [
        {
          href: "/admin/departments",
          label: "Departments",
          icon: "building",
        },
      ],
    });
  }

  if (canManageWorkspace) {
    const administrationItems: AppNavItem[] = [];
    administrationItems.push({
      href: "/admin/staff",
      label: "Staff profiles",
      icon: "user-cog",
    });
    administrationItems.push({
      href: "/admin/permissions",
      label: "Role permissions",
      icon: "settings",
    });
    if (profile.role === "super_admin") {
      administrationItems.push({
        href: "/admin/accountants",
        label: "Accountants",
        icon: "user-cog",
      });
    }
    administrationItems.push(
      { href: "/admin/settings", label: "Settings", icon: "settings" },
      { href: "/admin/audit-logs", label: "Audit log", icon: "scroll" },
      { href: "/admin/backups", label: "Backups & exports", icon: "wallet" },
      { href: "/admin/guides", label: "Workspace guides", icon: "briefcase" }
    );
    navGroups.push({
      label: "Administration",
      items: administrationItems,
    });
  }

  return (
    <AppShell
      accountAvatarPath={account?.avatar_path}
      notificationsHref={phase6Enabled ? "/notifications" : undefined}
      unreadNotifications={unreadCount}
      accountLabel={profile.role.replace("_", " ")}
      accountPosition={account?.job_title}
      accountProfileId={profile.id}
      freshlyAuthenticatedMobileSession={freshlyAuthenticatedMobileSession}
      accountName={
        account?.full_name?.trim() ||
        account?.email ||
        "Workspace account"
      }
      brandHref="/admin"
      navGroups={navGroups}
      settingsHref={canManageWorkspace ? "/admin/settings" : undefined}
      signOutAction={signOutWorkspaceUser}
      variant="admin"
    >
      {isConnectEnabled() && <ConnectDesktopAlerts />}
      {children}
    </AppShell>
  );
}
