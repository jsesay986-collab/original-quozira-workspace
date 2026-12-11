"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { AppRole } from "@/lib/supabase/database.types";

type NavigationLink = {
  href: string;
  label: string;
  visible: boolean;
};

export function AdminNavigation({
  canViewFinance,
  phase4Enabled,
  role,
}: {
  canViewFinance: boolean;
  phase4Enabled: boolean;
  role: AppRole;
}) {
  const pathname = usePathname();
  const canManageWorkspace = role === "super_admin" || role === "admin";
  const canViewTimeEntries =
    phase4Enabled &&
    (role === "super_admin" ||
      role === "admin" ||
      role === "manager" ||
      role === "employee");
  const canViewProjects = canViewTimeEntries;
  const canReviewRequests =
    role === "super_admin" || role === "admin" || role === "manager";

  const links: NavigationLink[] = [
    { href: "/admin", label: "Overview", visible: true },
    { href: "/admin/clients", label: "Clients", visible: true },
    { href: "/admin/projects", label: "Projects", visible: canViewProjects },
    {
      href: "/admin/work-requests",
      label: "Work requests",
      visible: phase4Enabled && canReviewRequests,
    },
    {
      href: "/admin/time-entries",
      label: "Time entries",
      visible: canViewTimeEntries,
    },
    { href: "/finance", label: "Finance", visible: canViewFinance },
    {
      href: "/admin/accountants",
      label: "Accountants",
      visible: role === "super_admin",
    },
    {
      href: "/admin/services",
      label: "Services",
      visible: phase4Enabled && canManageWorkspace,
    },
    {
      href: "/admin/subscriptions",
      label: "Subscriptions",
      visible: phase4Enabled && canManageWorkspace,
    },
    {
      href: "/admin/settings",
      label: "Workspace settings",
      visible: canManageWorkspace,
    },
    {
      href: "/admin/audit-logs",
      label: "Audit logs",
      visible: canManageWorkspace,
    },
  ];

  return (
    <nav
      aria-label="Workspace navigation"
      className="max-w-full overflow-x-auto pb-1"
    >
      <div className="flex min-w-max items-center gap-1.5">
        {links
          .filter((link) => link.visible)
          .map((link) => {
            const selected =
              link.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(link.href);

            return (
              <Link
                aria-current={selected ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                  selected
                    ? "bg-slate-900 text-white"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
                href={link.href}
                key={link.href}
              >
                {link.label}
              </Link>
            );
          })}
      </div>
    </nav>
  );
}
