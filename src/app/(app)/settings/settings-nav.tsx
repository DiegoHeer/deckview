"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const PAGES = [
  { href: "/settings/users", label: "Users" },
  { href: "/settings/email", label: "Email" },
] as const;

export function SettingsNav() {
  const path = usePathname();
  return (
    <nav
      aria-label="Settings"
      className="flex flex-col gap-0.5 max-[700px]:flex-row max-[700px]:flex-wrap"
    >
      <span className="px-2.5 pt-2.5 pb-1 font-mono text-[11px] font-medium tracking-[.06em] text-mu uppercase max-[700px]:hidden">
        Settings
      </span>
      {PAGES.map((page) => (
        <Link
          key={page.href}
          href={page.href}
          aria-current={path === page.href ? "page" : undefined}
          className="rounded-md px-2.5 py-1.5 text-sm text-mu hover:text-ink aria-[current=page]:bg-sf2 aria-[current=page]:font-medium aria-[current=page]:text-ink"
        >
          {page.label}
        </Link>
      ))}
    </nav>
  );
}
