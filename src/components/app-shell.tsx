"use client";

import { Capacitor } from "@capacitor/core";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  X,
  LayoutDashboard,
  Users,
  BarChart3,
  CreditCard,
  ReceiptText,
  Tags,
  WalletCards,
  FolderKanban,
  Clock3,
  ClipboardCheck,
  Building2,
  CalendarDays,
  Activity,
  Bell,
  UserRoundCog,
  Settings,
  ScrollText,
  ClipboardList,
  BriefcaseBusiness,
  UserRound,
  Mail,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useCallback,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { ProfileAvatar } from "@/components/profile-avatar";
import { PwaInstallButton } from "@/components/pwa-install-button";
import { QuoziraLogo } from "@/components/quozira-logo";
import { QuoziraWordmark } from "@/components/quozira-wordmark";
import { MobilePinGate } from "@/components/mobile-pin-gate";
import { NATIVE_BACK_EVENT } from "@/components/native-app-mode";

export type AppNavItem = {
  href: string;
  label: string;
  icon: AppIconName;
  exact?: boolean;
};

export type AppIconName =
  | "activity"
  | "bar-chart"
  | "briefcase"
  | "building"
  | "calendar"
  | "clipboard"
  | "clipboard-check"
  | "clock"
  | "credit-card"
  | "dashboard"
  | "folder"
  | "mail"
  | "receipt"
  | "scroll"
  | "settings"
  | "tags"
  | "user"
  | "user-cog"
  | "users"
  | "wallet";

const icons: Record<AppIconName, LucideIcon> = {
  activity: Activity,
  "bar-chart": BarChart3,
  briefcase: BriefcaseBusiness,
  building: Building2,
  calendar: CalendarDays,
  clipboard: ClipboardList,
  "clipboard-check": ClipboardCheck,
  clock: Clock3,
  "credit-card": CreditCard,
  dashboard: LayoutDashboard,
  folder: FolderKanban,
  mail: Mail,
  receipt: ReceiptText,
  scroll: ScrollText,
  settings: Settings,
  tags: Tags,
  user: UserRound,
  "user-cog": UserRoundCog,
  users: Users,
  wallet: WalletCards,
};

export type AppNavGroup = {
  label?: string;
  items: AppNavItem[];
};

type AppShellProps = {
  variant: "admin" | "portal";
  brandHref: string;
  accountName: string;
  accountPosition?: string | null;
  accountLabel: string;
  accountProfileId: string;
  accountAvatarPath?: string | null;
  notificationsHref?: string;
  unreadNotifications?: number;
  freshlyAuthenticatedMobileSession?: boolean;
  navGroups: AppNavGroup[];
  signOutAction: (formData: FormData) => void | Promise<void>;
  children: ReactNode;
};

export function AppShell({
  variant,
  brandHref,
  accountName,
  accountPosition,
  accountLabel,
  accountProfileId,
  accountAvatarPath,
  notificationsHref,
  unreadNotifications = 0,
  freshlyAuthenticatedMobileSession = false,
  navGroups,
  signOutAction,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const storageKey = `quozira:${variant}:sidebar-collapsed`;
  const desktopCollapsed = useSyncExternalStore(
    (onStoreChange) => {
      const handleChange = () => onStoreChange();
      window.addEventListener("storage", handleChange);
      window.addEventListener("quozira-sidebar-change", handleChange);
      return () => {
        window.removeEventListener("storage", handleChange);
        window.removeEventListener("quozira-sidebar-change", handleChange);
      };
    },
    () => localStorage.getItem(storageKey) === "true",
    () => false
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;

    const inactivityMinutes = 15;
    let inactivityTimer = window.setTimeout(() => {
      const signOutForm = document.querySelector<HTMLFormElement>(
        "form[data-workspace-sign-out]"
      );
      signOutForm?.requestSubmit();
    }, inactivityMinutes * 60_000);

    const resetInactivityTimer = () => {
      window.clearTimeout(inactivityTimer);
      inactivityTimer = window.setTimeout(() => {
        const signOutForm = document.querySelector<HTMLFormElement>(
          "form[data-workspace-sign-out]"
        );
        signOutForm?.requestSubmit();
      }, inactivityMinutes * 60_000);
    };

    const activityEvents: (keyof WindowEventMap)[] = [
      "pointerdown",
      "keydown",
      "touchstart",
      "scroll",
    ];
    for (const eventName of activityEvents) {
      window.addEventListener(eventName, resetInactivityTimer, { passive: true });
    }
    return () => {
      window.clearTimeout(inactivityTimer);
      for (const eventName of activityEvents) {
        window.removeEventListener(eventName, resetInactivityTimer);
      }
    };
  }, []);

  useEffect(() => {
    const baseTitle = document.title.replace(/^\(\d+\)\s*/, "");
    document.title = unreadNotifications > 0
      ? `(${unreadNotifications}) ${baseTitle}`
      : baseTitle;
  }, [unreadNotifications]);

  const closeMobileDrawer = useCallback(() => {
    setMobileOpen(false);
    window.setTimeout(() => menuButtonRef.current?.focus(), 0);
  }, []);

  useEffect(() => {
    const handleNativeBack = (event: Event) => {
      if (!mobileOpen) return;
      closeMobileDrawer();
      event.preventDefault();
    };

    window.addEventListener(NATIVE_BACK_EVENT, handleNativeBack);
    return () => window.removeEventListener(NATIVE_BACK_EVENT, handleNativeBack);
  }, [mobileOpen, closeMobileDrawer]);

  useLayoutEffect(() => {
    if (!mobileOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    drawerCloseRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeMobileDrawer();
      }
      if (event.key === "Tab" && drawerRef.current) {
        const focusable = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((element) => !element.hasAttribute("aria-hidden"));
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileOpen, closeMobileDrawer]);

  const toggleDesktopSidebar = () => {
    localStorage.setItem(storageKey, String(!desktopCollapsed));
    window.dispatchEvent(new Event("quozira-sidebar-change"));
  };

  const isSelected = (item: AppNavItem) =>
    item.exact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`);

  const activeNavGroup =
    navGroups.find((group) => group.items.some(isSelected)) ?? navGroups[0];
  const activeNavItems = activeNavGroup?.items ?? [];
  const selectedNavIndex = activeNavItems.findIndex(isSelected);
  const primaryNavStart =
    activeNavItems.length <= 3
      ? 0
      : Math.max(0, Math.min(selectedNavIndex - 1, activeNavItems.length - 3));
  const primaryNavItems = activeNavItems.slice(primaryNavStart, primaryNavStart + 3);
  for (const item of navGroups[0]?.items ?? []) {
    if (primaryNavItems.length >= 3) break;
    if (!primaryNavItems.some((primaryItem) => primaryItem.href === item.href)) {
      primaryNavItems.push(item);
    }
  }

  const sidebarContent = (mobile: boolean) => (
    <div className="flex h-full flex-col">
      <div
        className={`flex h-[68px] items-center border-b border-slate-200/80 px-4 ${
          desktopCollapsed && !mobile ? "justify-center" : "justify-between"
        }`}
      >
        <Link
          aria-label="Quozira Workspace home"
          className="flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          href={brandHref}
        >
          <QuoziraLogo size={40} />
          {(!desktopCollapsed || mobile) && (
            <QuoziraWordmark className="h-8 w-[112px] object-contain object-left" />
          )}
        </Link>
        {mobile ? (
          <button
            aria-label="Close navigation"
            className="grid size-11 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            onClick={closeMobileDrawer}
            ref={drawerCloseRef}
            type="button"
          >
            <X aria-hidden="true" size={21} />
          </button>
        ) : (
          !desktopCollapsed && (
            <button
              aria-label="Collapse desktop sidebar"
              className="grid size-11 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              onClick={toggleDesktopSidebar}
              type="button"
            >
              <PanelLeftClose aria-hidden="true" size={20} />
            </button>
          )
        )}
      </div>

      <nav
        aria-label={variant === "admin" ? "Workspace navigation" : "Client portal navigation"}
        className="flex-1 overflow-y-auto px-3 py-4"
      >
        {navGroups.map((group, groupIndex) => (
          <div className={groupIndex > 0 ? "mt-5" : ""} key={group.label ?? groupIndex}>
            {group.label && (!desktopCollapsed || mobile) && (
              <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
                {group.label}
              </p>
            )}
            <div className="space-y-1">
              {group.items.map((item) => {
                const selected = isSelected(item);
                const Icon = icons[item.icon];
                return (
                  <Link
                    aria-current={selected ? "page" : undefined}
                    className={`group flex min-h-11 items-center rounded-xl px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                      selected
                        ? "bg-[var(--brand-navy)] text-white shadow-sm"
                        : "text-slate-700 hover:bg-slate-100 hover:text-slate-950"
                    } ${desktopCollapsed && !mobile ? "justify-center" : "gap-3"}`}
                    href={item.href}
                    key={item.href}
                    onClick={mobile ? closeMobileDrawer : undefined}
                    title={desktopCollapsed && !mobile ? item.label : undefined}
                  >
                    <Icon aria-hidden="true" className="shrink-0" size={19} />
                    {(!desktopCollapsed || mobile) && (
                      <span className="truncate">{item.label}</span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-200/80 p-3">
        {(!desktopCollapsed || mobile) ? (
          <form action={signOutAction} data-workspace-sign-out>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="truncate text-sm font-semibold text-slate-950">
                {accountName}
                {accountPosition && (
                  <span className="font-normal text-slate-600"> · {accountPosition}</span>
                )}
              </p>
              <p className="mt-0.5 truncate text-xs text-slate-500">{accountLabel}</p>
              <button
                className="mt-3 inline-flex min-h-10 w-full items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                type="submit"
              >
                Sign out
              </button>
            </div>
          </form>
        ) : (
          <form action={signOutAction} data-workspace-sign-out>
            <button
              aria-label={`Sign out ${accountName}`}
              className="grid size-11 w-full place-items-center rounded-xl text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              title="Sign out"
              type="submit"
            >
              <LogOut aria-hidden="true" size={19} />
            </button>
          </form>
        )}
      </div>
    </div>
  );

  return (
    <MobilePinGate
      freshlyAuthenticatedMobileSession={freshlyAuthenticatedMobileSession}
      profileId={accountProfileId}
      signOutAction={signOutAction}
    >
      <div
        className="workspace-app-shell min-h-screen bg-[var(--brand-surface)] text-slate-950"
        data-workspace-home={brandHref}
        data-workspace-variant={variant}
      >
      <a
        className="fixed left-4 top-3 z-[100] -translate-y-20 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white shadow-lg transition-transform focus:translate-y-0"
        href="#workspace-main"
      >
        Skip to main content
      </a>
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden border-r border-slate-200 bg-white lg:block ${
          desktopCollapsed ? "w-[76px]" : "w-[280px]"
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            aria-label="Close navigation overlay"
            className="absolute inset-0 size-full bg-slate-950/45"
            onClick={closeMobileDrawer}
            type="button"
          />
          <aside
            aria-label="Mobile navigation"
            aria-modal="true"
            className="absolute inset-y-0 left-0 w-[min(86vw,320px)] border-r border-slate-200 bg-white shadow-2xl"
            role="dialog"
            ref={drawerRef}
          >
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      <div className={`min-h-screen ${desktopCollapsed ? "lg:pl-[76px]" : "lg:pl-[280px]"}`}>
        <header className="workspace-app-header sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur">
          <div className="flex h-[68px] items-center justify-between px-4 sm:px-6">
            <button
              aria-expanded={!desktopCollapsed}
              aria-label={
                desktopCollapsed
                  ? "Expand desktop sidebar"
                  : "Collapse desktop sidebar"
              }
              className="hidden size-11 place-items-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 lg:grid"
              onClick={toggleDesktopSidebar}
              type="button"
            >
              {desktopCollapsed ? (
                <PanelLeftOpen aria-hidden="true" size={21} />
              ) : (
                <Menu aria-hidden="true" size={21} />
              )}
            </button>
            <button
              aria-expanded={mobileOpen}
              aria-label="Open navigation"
              className="grid size-11 place-items-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 lg:hidden"
              onClick={() => setMobileOpen(true)}
              ref={menuButtonRef}
              type="button"
            >
              <Menu aria-hidden="true" size={21} />
            </button>

            <div className="workspace-header-brand flex min-w-0 items-center gap-2 lg:hidden">
              <QuoziraLogo className="workspace-header-logo rounded-lg" size={36} />
              <QuoziraWordmark className="workspace-header-wordmark hidden h-7 w-[96px] object-contain object-left sm:block" />
              <div className="workspace-header-title hidden min-w-0 flex-col">
                <span className="truncate text-sm font-bold leading-tight">
                  Quozira Workspace
                </span>
                <span className="text-[10px] font-medium uppercase tracking-[0.14em] opacity-75">
                  {variant === "admin" ? "Staff workspace" : "Client portal"}
                </span>
              </div>
            </div>

            <div className="workspace-header-actions ml-auto flex min-w-0 items-center gap-3">
              <div className="workspace-header-install">
                <PwaInstallButton />
              </div>
              {notificationsHref && (
                <Link
                  aria-label={
                    unreadNotifications > 0
                      ? `Notifications, ${unreadNotifications} unread`
                      : "Notifications"
                  }
                  className="relative grid size-11 place-items-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                  href={notificationsHref}
                  data-workspace-notifications
                  title="Notifications"
                >
                  <Bell aria-hidden="true" size={20} />
                  {unreadNotifications > 0 && (
                    <span className="absolute right-1 top-1 min-w-5 rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-5 text-white">
                      {unreadNotifications > 99 ? "99+" : unreadNotifications}
                    </span>
                  )}
                </Link>
              )}
              <div className="workspace-header-account-info hidden text-right sm:block">
                <p className="max-w-[220px] truncate text-sm font-semibold text-slate-950">
                  {accountName}
                </p>
                <p className="max-w-[260px] truncate text-xs text-slate-600">
                  {accountPosition || accountLabel}
                </p>
              </div>
              <Link
                aria-label="View and edit your profile"
                className="workspace-header-avatar inline-flex rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
                href="/profile"
                title="Edit your profile"
              >
                <ProfileAvatar
                  avatarPath={accountAvatarPath ?? null}
                  name={accountName}
                  profileId={accountProfileId}
                  size={40}
                />
              </Link>
            </div>
          </div>
        </header>
        <main
          className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8"
          id="workspace-main"
          tabIndex={-1}
        >
          {children}
        </main>
      </div>
      <nav aria-label="App navigation" className="native-app-bottom-nav">
        {primaryNavItems.map((item) => {
          const Icon = icons[item.icon];
          const selected = isSelected(item);
          return (
            <Link
              aria-current={selected ? "page" : undefined}
              className="native-app-tab"
              href={item.href}
              key={item.href}
            >
              <Icon aria-hidden="true" size={21} strokeWidth={selected ? 2.4 : 1.8} />
              <span>{item.label}</span>
            </Link>
          );
        })}
        <button
          aria-expanded={mobileOpen}
          aria-label="More navigation options"
          className="native-app-tab"
          onClick={() => setMobileOpen(true)}
          type="button"
        >
          <Menu aria-hidden="true" size={21} />
          <span>More</span>
        </button>
      </nav>
      </div>
    </MobilePinGate>
  );
}
