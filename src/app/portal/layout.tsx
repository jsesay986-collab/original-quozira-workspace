import { Suspense, type ReactNode } from "react";
import { io } from "next/cache";
import { AppShell, type AppNavGroup } from "@/components/app-shell";
import { requireClientProfile } from "@/lib/auth/guards";
import { consumeMobilePinLoginBypass } from "@/lib/mobile/auth-session";
import { isPhase4Enabled } from "@/lib/phase4/availability";
import {
  isPhase5Enabled,
  isChatMessagesEnabled,
} from "@/lib/phase5/availability";
import { isPhase8Enabled } from "@/lib/phase8/availability";
import { isPhase6Enabled } from "@/lib/phase6/availability";
import { isPhase7Enabled } from "@/lib/phase7/availability";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { signOutPortalUser } from "./actions";

export default function PortalLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12">
          <p className="text-sm text-zinc-600">Checking client access...</p>
        </main>
      }
    >
      <ClientPortal>{children}</ClientPortal>
    </Suspense>
  );
}

async function ClientPortal({ children }: { children: ReactNode }) {
  await io();
  const profile = await requireClientProfile();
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

  const navGroups: AppNavGroup[] = [
    {
      items: [
        {
          href: "/portal",
          label: "Overview",
          icon: "dashboard",
          exact: true,
        },
        {
          href: "/portal/account",
          label: "Account",
          icon: "user",
        },
        {
          href: "/portal/handbook",
          label: "Portal guide",
          icon: "clipboard",
        },
      ],
    },
  ];

  if (phase4Enabled) {
    navGroups.push({
      label: "My workspace",
      items: [
        {
          href: "/portal/services",
          label: "My Services",
          icon: "briefcase",
        },
        {
          href: "/portal/projects",
          label: "My Projects",
          icon: "folder",
        },
        {
          href: "/portal/work-requests",
          label: "Work requests",
          icon: "clipboard",
        },
      ],
    });
  }

  if (phase5Enabled) {
    navGroups.push({
      label: "Support",
      items: [
        {
          href: "/portal/tickets",
          label: "Support tickets",
          icon: "clipboard",
        },
      ],
    });
  }

  if (phase8Enabled) {
    navGroups.push({
      label: "Documents",
      items: [
        {
          href: "/portal/documents",
          label: "Shared documents",
          icon: "building",
        },
      ],
    });
  }

  if (isChatMessagesEnabled()) {
    navGroups.push({
      label: "Messages",
      items: [
        {
          href: "/portal/messages",
          label: "Website chat",
          icon: "briefcase",
        },
      ],
    });
  }

  if (isPhase7Enabled()) {
    navGroups.push({
      label: "Billing",
      items: [
        {
          href: "/portal/quotations",
          label: "Quotations",
          icon: "clipboard",
        },
        {
          href: "/portal/invoices",
          label: "Invoices",
          icon: "receipt",
        },
      ],
    });
  }

  return (
    <AppShell
      accountAvatarPath={account?.avatar_path}
      notificationsHref={phase6Enabled ? "/notifications" : undefined}
      unreadNotifications={unreadCount}
      accountLabel="Client account"
      accountPosition={account?.job_title}
      accountProfileId={profile.id}
      freshlyAuthenticatedMobileSession={freshlyAuthenticatedMobileSession}
      accountName={
        account?.full_name?.trim() ||
        account?.email ||
        "Client account"
      }
      brandHref="/portal"
      navGroups={navGroups}
      settingsHref="/portal/account"
      signOutAction={signOutPortalUser}
      variant="portal"
    >
      {children}
    </AppShell>
  );
}
