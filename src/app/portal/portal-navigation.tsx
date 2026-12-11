"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOutPortalUser } from "./actions";

const links: Array<{ href: string; label: string; phase4Only?: boolean }> = [
  { href: "/portal", label: "Overview" },
  { href: "/portal/services", label: "My Services", phase4Only: true },
  { href: "/portal/projects", label: "My Projects", phase4Only: true },
  { href: "/portal/work-requests", label: "Work requests", phase4Only: true },
  { href: "/portal/account", label: "Account" },
];

export function PortalNavigation({
  phase4Enabled,
}: {
  phase4Enabled: boolean;
}) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Client portal navigation"
      className="flex flex-wrap items-center gap-2"
    >
      {links
        .filter((link) => phase4Enabled || !link.phase4Only)
        .map((link) => {
          const selected =
            link.href === "/portal"
              ? pathname === link.href
              : pathname.startsWith(link.href);

          return (
            <Link
              aria-current={selected ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 ${
                selected
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
              href={link.href}
              key={link.href}
            >
              {link.label}
            </Link>
          );
        })}
      <form action={signOutPortalUser}>
        <button
          aria-label="Sign out of Quozira Workspace"
          className="inline-flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          type="submit"
        >
          Sign out
        </button>
      </form>
    </nav>
  );
}
