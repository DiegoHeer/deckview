"use client";

import { useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";

export type MenuUser = {
  name: string;
  email: string;
  role: "admin" | "member";
};

export function initials(user: Pick<MenuUser, "name" | "email">): string {
  const words = (user.name || user.email).split(/[\s@.]+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

export function AccountMenu({
  user,
  logoutUrl,
}: {
  user: MenuUser;
  logoutUrl?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  async function signOut() {
    await authClient.signOut();
    location.assign(logoutUrl ?? "/sign-in");
  }

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label="Account"
        title="Your account, people and sign out"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="grid size-7 cursor-pointer place-items-center rounded-full bg-ac text-xs font-semibold text-white"
      >
        {initials(user)}
      </button>
      {open && (
        <div className="menu" role="menu">
          <div className="mb-1 border-b border-bd px-2 pt-1.5 pb-2">
            <b className="block text-sm font-medium">
              {user.name || user.email}
            </b>
            <small className="text-xs text-mu">
              {user.role === "admin" ? "Admin" : "Member"} · {user.email}
            </small>
          </div>
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            onClick={signOut}
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
