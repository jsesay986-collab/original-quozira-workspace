"use client";

import { Capacitor } from "@capacitor/core";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  X,
  Search,
  Sun,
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

type WorkspaceSearchResult = {
  id: string;
  label: string;
  detail: string;
  href: string;
  icon: AppIconName;
};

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

function isWorkspaceSearchResult(value: unknown): value is WorkspaceSearchResult {
  if (typeof value !== "object" || value === null) return false;
  const result = value as Record<string, unknown>;
  return (
    typeof result.id === "string" &&
    typeof result.label === "string" &&
    typeof result.detail === "string" &&
    typeof result.href === "string" &&
    result.href.startsWith("/") &&
    !result.href.startsWith("//") &&
    typeof result.icon === "string" &&
    Object.prototype.hasOwnProperty.call(icons, result.icon)
  );
}

function isWorkspaceSearchPayload(
  value: unknown
): value is { results: WorkspaceSearchResult[] } {
  if (typeof value !== "object" || value === null) return false;
  const payload = value as Record<string, unknown>;
  return (
    Array.isArray(payload.results) &&
    payload.results.every(isWorkspaceSearchResult)
  );
}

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
  settingsHref?: string;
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
  settingsHref,
  notificationsHref,
  unreadNotifications = 0,
  freshlyAuthenticatedMobileSession = false,
  navGroups,
  signOutAction,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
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
  const theme = useSyncExternalStore(
    (onStoreChange) => {
      const handleChange = () => onStoreChange();
      window.addEventListener("storage", handleChange);
      window.addEventListener("quozira-theme-change", handleChange);
      return () => {
        window.removeEventListener("storage", handleChange);
        window.removeEventListener("quozira-theme-change", handleChange);
      };
    },
    () => localStorage.getItem("quozira:theme") === "dark" ? "dark" : "light",
    () => "light"
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [recordSearchResults, setRecordSearchResults] = useState<
    WorkspaceSearchResult[]
  >([]);
  const [recordSearchLoading, setRecordSearchLoading] = useState(false);
  const [recordSearchError, setRecordSearchError] = useState(false);
  const darkMode = theme === "dark";
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const query = searchQuery.trim();
    if (query.length < 2) return;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      void (async () => {
        try {
          const response = await fetch(
            `/api/workspace/search?q=${encodeURIComponent(query)}`,
            { cache: "no-store", signal: controller.signal }
          );
          if (!response.ok) throw new Error("Workspace search failed.");
          const payload: unknown = await response.json();
          if (!isWorkspaceSearchPayload(payload)) {
            throw new Error("Workspace search returned an invalid response.");
          }
          setRecordSearchResults(payload.results);
        } catch {
          if (controller.signal.aborted) return;
          console.error("[workspace-search] Request failed.");
          setRecordSearchError(true);
        } finally {
          if (!controller.signal.aborted) setRecordSearchLoading(false);
        }
      })();
    }, 250);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [searchQuery]);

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

  const toggleTheme = () => {
    const nextTheme = darkMode ? "light" : "dark";
    localStorage.setItem("quozira:theme", nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    window.dispatchEvent(new Event("quozira-theme-change"));
  };

  const isSelected = (item: AppNavItem) =>
    item.exact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`);

  const currentNavItem = navGroups
    .flatMap((group) => group.items)
    .filter(isSelected)
    .sort((left, right) => right.href.length - left.href.length)[0];
  const searchTerm = searchQuery.trim().toLowerCase();
  const searchResults = searchTerm
    ? navGroups
        .flatMap((group) =>
          group.items.map((item) => ({
            ...item,
            groupLabel: group.label ?? "Workspace",
          }))
        )
        .filter(
          (item, index, items) =>
            items.findIndex((candidate) => candidate.href === item.href) === index &&
            `${item.label} ${item.groupLabel}`.toLowerCase().includes(searchTerm)
        )
        .slice(0, 6)
    : [];
  const hasSearchDropdownContent =
    searchResults.length > 0 ||
    recordSearchResults.length > 0 ||
    recordSearchLoading ||
    recordSearchError ||
    searchTerm.length > 0;

  const clearWorkspaceSearch = () => {
    setSearchOpen(false);
    setMobileSearchOpen(false);
    setSearchQuery("");
    setRecordSearchResults([]);
    setRecordSearchLoading(false);
    setRecordSearchError(false);
  };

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
        className={`flex h-[72px] items-center border-b border-white/10 px-4 ${
          desktopCollapsed && !mobile ? "justify-center" : "justify-between"
        }`}
      >
        {(!desktopCollapsed || mobile) && (
          <Link
            aria-label="Quozira Workspace home"
            className="min-w-0 truncate text-sm font-semibold tracking-wide text-white"
            href={brandHref}
          >
            QUOZIRA
          </Link>
        )}
        {mobile ? (
          <button
            aria-label="Close navigation"
            className="grid size-11 shrink-0 place-items-center rounded-lg text-white/75 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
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
              className="grid size-11 shrink-0 place-items-center rounded-lg text-white/75 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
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
        {navGroups.map((group, groupIndex) => {
          const groupKey = group.label ?? `group-${groupIndex}`;
          const groupExpanded =
            expandedGroups[groupKey] ??
            (groupIndex === 0 || group.items.some(isSelected));

          return (
            <div className={groupIndex > 0 ? "mt-5" : ""} key={groupKey}>
              {group.label && (!desktopCollapsed || mobile) && (
                <button
                  aria-expanded={groupExpanded}
                  className="mb-2 flex min-h-8 w-full items-center justify-between rounded-md px-3 text-left text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55 transition-colors hover:text-white/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  onClick={() =>
                    setExpandedGroups((current) => ({
                      ...current,
                      [groupKey]: !groupExpanded,
                    }))
                  }
                  type="button"
                >
                  <span>{group.label}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`transition-transform ${groupExpanded ? "" : "-rotate-90"}`}
                    size={15}
                  />
                </button>
              )}
              {(groupExpanded || (desktopCollapsed && !mobile) || !group.label) && (
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const selected = isSelected(item);
                    const Icon = icons[item.icon];
                    return (
                      <Link
                        aria-current={selected ? "page" : undefined}
                        className={`group relative flex min-h-11 items-center rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                          selected
                            ? "bg-white/10 text-white shadow-sm before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-[#16B8B0]"
                            : "text-white/75 hover:bg-white/[0.07] hover:text-white"
                        } ${desktopCollapsed && !mobile ? "justify-center" : "gap-3"}`}
                        href={item.href}
                        key={item.href}
                        onClick={mobile ? closeMobileDrawer : undefined}
                        title={desktopCollapsed && !mobile ? item.label : undefined}
                      >
                        <Icon
                          aria-hidden="true"
                          className={`shrink-0 ${selected ? "text-[#16B8B0]" : "text-white/65 group-hover:text-white"}`}
                          size={19}
                        />
                        {(!desktopCollapsed || mobile) && (
                          <span className="truncate">{item.label}</span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3">
        {(!desktopCollapsed || mobile) ? (
          <form action={signOutAction} data-workspace-sign-out>
            <div className="rounded-xl border border-white/10 bg-white/[0.06] p-3">
              <Link
                className="flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                href="/profile"
              >
                <ProfileAvatar
                  avatarPath={accountAvatarPath ?? null}
                  name={accountName}
                  profileId={accountProfileId}
                  size={38}
                />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-white">
                    {accountName}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-white/60">
                    {accountPosition || accountLabel}
                  </span>
                </span>
              </Link>
              <button
                className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] px-3 text-sm font-medium text-white/85 transition-colors hover:bg-white/[0.12] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                type="submit"
              >
                <LogOut aria-hidden="true" size={16} />
                Sign out
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <Link aria-label="View your profile" className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" href="/profile" title="Profile">
              <ProfileAvatar
                avatarPath={accountAvatarPath ?? null}
                name={accountName}
                profileId={accountProfileId}
                size={36}
              />
            </Link>
            <form action={signOutAction} data-workspace-sign-out>
              <button
                aria-label={`Sign out ${accountName}`}
                className="grid size-10 place-items-center rounded-lg text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                title="Sign out"
                type="submit"
              >
                <LogOut aria-hidden="true" size={18} />
              </button>
            </form>
          </div>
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
        className="workspace-app-shell min-h-screen bg-[var(--brand-surface)] text-[var(--foreground)]"
        data-workspace-home={brandHref}
        data-workspace-variant={variant}
      >
      <a
        className="fixed left-4 top-3 z-[100] -translate-y-20 rounded-lg bg-[var(--brand-navy)] px-4 py-3 text-sm font-semibold text-white shadow-lg transition-transform focus:translate-y-0"
        href="#workspace-main"
      >
        Skip to main content
      </a>
      <aside
        aria-label="Personal navigation"
        className="fixed inset-y-0 left-0 z-50 hidden w-[56px] flex-col items-center border-r border-white/10 bg-[var(--brand-navy-deep)] py-3 lg:flex"
      >
        <Link
          aria-label="Quozira Workspace home"
          className="grid size-10 place-items-center"
          href={brandHref}
        >
          <QuoziraLogo inverse size={32} />
        </Link>
        <nav className="mt-5 flex flex-1 flex-col items-center gap-2">
          {activeNavItems.slice(0, 7).map((item) => {
            const Icon = icons[item.icon];
            const selected = isSelected(item);
            return (
              <Link
                aria-current={selected ? "page" : undefined}
                aria-label={item.label}
                className={`grid size-10 place-items-center rounded-md transition-colors ${
                  selected
                    ? "bg-white text-[var(--brand-navy)]"
                    : "text-white/70 hover:bg-white/10 hover:text-white"
                }`}
                href={item.href}
                key={item.href}
                title={item.label}
              >
                <Icon aria-hidden="true" size={19} />
              </Link>
            );
          })}
        </nav>
        <Link
          aria-label="View profile"
          className="grid size-10 place-items-center"
          href="/profile"
          title="Profile"
        >
          <ProfileAvatar
            avatarPath={accountAvatarPath ?? null}
            name={accountName}
            profileId={accountProfileId}
            size={34}
          />
        </Link>
      </aside>

      <aside
        className={`fixed inset-y-0 left-[56px] z-40 hidden border-r border-white/10 bg-[var(--brand-navy)] lg:block ${
          desktopCollapsed ? "w-[76px]" : "w-[220px]"
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            aria-label="Close navigation overlay"
            className="absolute inset-0 size-full bg-slate-950/55"
            onClick={closeMobileDrawer}
            type="button"
          />
          <aside
            aria-label="Mobile navigation"
            aria-modal="true"
            className="absolute inset-y-0 left-0 w-[min(86vw,320px)] border-r border-white/10 bg-[var(--brand-navy)] shadow-2xl"
            role="dialog"
            ref={drawerRef}
          >
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      <div className={`min-h-screen ${desktopCollapsed ? "lg:pl-[132px]" : "lg:pl-[276px]"}`}>
        <header className="workspace-app-header sticky top-0 z-30 border-b border-[var(--brand-border)] bg-[var(--brand-card)]">
          <div className="flex min-h-[64px] items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
            <button
              aria-expanded={!desktopCollapsed}
              aria-label={
                desktopCollapsed
                  ? "Expand desktop sidebar"
                  : "Collapse desktop sidebar"
              }
              className="hidden size-10 place-items-center rounded-lg border border-[var(--brand-border)] bg-[var(--brand-card)] text-[var(--foreground)] transition-colors hover:bg-[var(--brand-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] lg:grid"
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
              className="grid size-10 place-items-center rounded-lg border border-[var(--brand-border)] bg-[var(--brand-card)] text-[var(--foreground)] transition-colors hover:bg-[var(--brand-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] lg:hidden"
              onClick={() => setMobileOpen(true)}
              ref={menuButtonRef}
              type="button"
            >
              <Menu aria-hidden="true" size={21} />
            </button>

            <div className="workspace-header-brand flex min-w-0 items-center gap-2 lg:hidden">
              <QuoziraLogo className="workspace-header-logo rounded-lg" size={36} />
              <div className="workspace-header-title hidden min-w-0 flex-col">
                <span className="truncate text-sm font-bold leading-tight">
                  Quozira Workspace
                </span>
                <span className="text-[10px] font-medium uppercase tracking-[0.14em] opacity-75">
                  {variant === "admin" ? "Staff workspace" : "Client portal"}
                </span>
              </div>
            </div>
            <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-2 text-sm md:flex">
              <Link
                className="shrink-0 font-medium text-[var(--brand-muted)] transition-colors hover:text-[var(--foreground)]"
                href={brandHref}
              >
                {variant === "portal" ? "Client portal" : brandHref === "/finance" ? "Finance" : "Workspace"}
              </Link>
              {currentNavItem && (
                <>
                  <ChevronRight aria-hidden="true" className="shrink-0 text-slate-400" size={15} />
                  <span aria-current="page" className="truncate font-semibold text-[var(--foreground)]">
                    {currentNavItem.label}
                  </span>
                </>
              )}
            </nav>
            </div>

            <div className="workspace-header-actions ml-auto flex min-w-0 items-center gap-2 sm:gap-3">
              <button
                aria-expanded={mobileSearchOpen}
                aria-label={mobileSearchOpen ? "Close workspace search" : "Open workspace search"}
                className="grid size-10 shrink-0 place-items-center rounded-lg text-[var(--brand-muted)] transition-colors hover:bg-[var(--brand-surface)] hover:text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] xl:hidden"
                onClick={() => {
                  if (mobileSearchOpen) {
                    clearWorkspaceSearch();
                  } else {
                    setMobileSearchOpen(true);
                    setSearchOpen(true);
                  }
                }}
                type="button"
              >
                {mobileSearchOpen ? (
                  <X aria-hidden="true" size={20} />
                ) : (
                  <Search aria-hidden="true" size={20} />
                )}
              </button>
              <div
                className={`relative w-[min(24vw,17rem)] ${
                  mobileSearchOpen
                    ? "fixed inset-x-4 top-[calc(72px+env(safe-area-inset-top))] z-[70] w-auto xl:static xl:inset-auto xl:z-auto xl:w-[min(24vw,17rem)]"
                    : "hidden xl:block"
                }`}
              >
                <form
                  aria-label="Search workspace pages"
                  className="relative"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const firstResult = searchResults[0] ?? recordSearchResults[0];
                    if (firstResult) {
                      clearWorkspaceSearch();
                      router.push(firstResult.href);
                    }
                  }}
                  role="search"
                >
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--brand-muted)]"
                    size={17}
                  />
                  <input
                    aria-controls="workspace-search-results"
                    aria-expanded={searchOpen && hasSearchDropdownContent}
                    aria-autocomplete="list"
                    aria-label="Search workspace pages and records"
                    autoComplete="off"
                    autoFocus={mobileSearchOpen}
                    className="h-10 w-full rounded-lg border border-[var(--brand-border)] bg-[var(--brand-surface)] py-2 pl-9 pr-3 text-sm text-[var(--foreground)] outline-none transition focus:border-[var(--brand-blue)] focus:bg-[var(--brand-card)] focus:ring-2 focus:ring-[var(--brand-blue)]/15"
                    onBlur={() =>
                      window.setTimeout(() => {
                        setSearchOpen(false);
                        setMobileSearchOpen(false);
                      }, 120)
                    }
                    onChange={(event) => {
                      const nextQuery = event.target.value;
                      setSearchQuery(nextQuery);
                      setRecordSearchResults([]);
                      setRecordSearchError(false);
                      setRecordSearchLoading(nextQuery.trim().length >= 2);
                      setSearchOpen(true);
                    }}
                    onFocus={() => setSearchOpen(true)}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") {
                        clearWorkspaceSearch();
                      }
                    }}
                    placeholder="Search pages and records"
                    role="combobox"
                    type="search"
                    value={searchQuery}
                  />
                </form>
                {searchOpen && hasSearchDropdownContent && (
                  <div
                    className="absolute right-0 top-full z-50 mt-2 max-h-[min(28rem,70vh)] w-[min(26rem,90vw)] overflow-y-auto rounded-xl border border-[var(--brand-border)] bg-[var(--brand-card)] p-1.5 shadow-[var(--brand-shadow-menu)]"
                    id="workspace-search-results"
                    role="listbox"
                  >
                    {searchResults.length > 0 && (
                      <div>
                        <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--brand-muted)]">
                          Pages
                        </p>
                        {searchResults.map((item) => {
                          const Icon = icons[item.icon];
                          return (
                            <Link
                              aria-label={`${item.label}, ${item.groupLabel}`}
                              className="flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm text-[var(--foreground)] transition-colors hover:bg-[var(--brand-surface)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--brand-blue)]"
                              href={item.href}
                              key={item.href}
                              onClick={clearWorkspaceSearch}
                              role="option"
                            >
                              <Icon aria-hidden="true" className="text-[var(--brand-blue)]" size={17} />
                              <span className="min-w-0 flex-1 truncate font-medium">{item.label}</span>
                              <span className="shrink-0 text-xs text-[var(--brand-muted)]">{item.groupLabel}</span>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                    {recordSearchResults.length > 0 && (
                      <div>
                        <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--brand-muted)]">
                          Workspace records
                        </p>
                        {recordSearchResults.map((item) => {
                          const Icon = icons[item.icon];
                          return (
                            <Link
                              aria-label={`${item.label}, ${item.detail}`}
                              className="flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm text-[var(--foreground)] transition-colors hover:bg-[var(--brand-surface)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--brand-blue)]"
                              href={item.href}
                              key={`${item.icon}:${item.id}`}
                              onClick={clearWorkspaceSearch}
                              role="option"
                            >
                              <Icon aria-hidden="true" className="text-[var(--brand-blue)]" size={17} />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium">{item.label}</span>
                                <span className="block truncate text-xs text-[var(--brand-muted)]">{item.detail}</span>
                              </span>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                    {recordSearchLoading && (
                      <p className="px-3 py-3 text-sm text-[var(--brand-muted)]" role="status">
                        Searching workspace records...
                      </p>
                    )}
                    {recordSearchError && (
                      <p className="px-3 py-3 text-sm text-[var(--brand-danger)]" role="status">
                        Workspace record search is unavailable. Try again.
                      </p>
                    )}
                    {searchTerm.length < 2 && (
                      <p className="px-3 py-3 text-sm text-[var(--brand-muted)]" role="status">
                        Enter at least 2 characters to search records.
                      </p>
                    )}
                    {searchTerm.length >= 2 &&
                      !recordSearchLoading &&
                      !recordSearchError &&
                      recordSearchResults.length === 0 && (
                        <p className="px-3 py-3 text-sm text-[var(--brand-muted)]" role="status">
                          No matching workspace records.
                        </p>
                      )}
                  </div>
                )}
              </div>
              <Link
                aria-label="Help and support"
                className="hidden size-10 shrink-0 place-items-center rounded-lg text-[var(--brand-muted)] transition-colors hover:bg-[var(--brand-surface)] hover:text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)] sm:grid"
                href={variant === "portal" ? "/portal/handbook" : "/admin/handbook"}
                title="Help and support"
              >
                <CircleHelp aria-hidden="true" size={20} />
              </Link>
              <button
                aria-label={darkMode ? "Switch to light theme" : "Switch to dark theme"}
                className="grid size-10 shrink-0 place-items-center rounded-lg text-[var(--brand-muted)] transition-colors hover:bg-[var(--brand-surface)] hover:text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
                onClick={toggleTheme}
                title={darkMode ? "Switch to light theme" : "Switch to dark theme"}
                type="button"
              >
                {darkMode ? (
                  <Sun aria-hidden="true" size={19} />
                ) : (
                  <Moon aria-hidden="true" size={19} />
                )}
              </button>
              <div className="workspace-header-install hidden lg:block">
                <PwaInstallButton />
              </div>
              {notificationsHref && (
                <Link
                  aria-label={
                    unreadNotifications > 0
                      ? `Notifications, ${unreadNotifications} unread`
                      : "Notifications"
                  }
                  className="relative grid size-10 shrink-0 place-items-center rounded-lg border border-[var(--brand-border)] bg-[var(--brand-card)] text-[var(--foreground)] transition-colors hover:bg-[var(--brand-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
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
              <div className="workspace-header-account-info hidden text-right xl:block">
                <p className="max-w-[220px] truncate text-sm font-semibold text-[var(--foreground)]">
                  {accountName}
                </p>
                <p className="max-w-[260px] truncate text-xs text-[var(--brand-muted)]">
                  {accountPosition || accountLabel}
                </p>
              </div>
              <details className="relative">
                <summary
                  aria-label="Open profile menu"
                  className="workspace-header-avatar flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-blue)]"
                  title="Profile and settings"
                >
                  <ProfileAvatar
                    avatarPath={accountAvatarPath ?? null}
                    name={accountName}
                    profileId={accountProfileId}
                    size={38}
                  />
                  <ChevronDown
                    aria-hidden="true"
                    className="hidden text-[var(--brand-muted)] sm:block"
                    size={15}
                  />
                </summary>
                <div className="absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-card)] p-2 shadow-[var(--brand-shadow-menu)]">
                  <div className="border-b border-[var(--brand-border)] px-3 py-2">
                    <p className="truncate text-sm font-semibold text-[var(--foreground)]">
                      {accountName}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[var(--brand-muted)]">
                      {accountLabel}
                    </p>
                  </div>
                  <Link
                    className="mt-1 flex min-h-10 items-center rounded-lg px-3 text-sm font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--brand-surface)]"
                    href="/profile"
                  >
                    Profile
                  </Link>
                  {settingsHref && (
                    <Link
                      className="flex min-h-10 items-center rounded-lg px-3 text-sm font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--brand-surface)]"
                      href={settingsHref}
                    >
                      Settings
                    </Link>
                  )}
                  <form action={signOutAction} data-workspace-sign-out>
                    <button
                      className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-medium text-[var(--brand-muted)] transition-colors hover:bg-[var(--brand-surface)] hover:text-[var(--foreground)]"
                      type="submit"
                    >
                      <LogOut aria-hidden="true" size={16} />
                      Sign out
                    </button>
                  </form>
                </div>
              </details>
            </div>
          </div>
        </header>
        <main
          className="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 lg:px-7 lg:py-7"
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
