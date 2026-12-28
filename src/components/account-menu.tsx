"use client";

import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { Avatar } from "./avatar";
import { Icon } from "./icon";
import { ThemePicker } from "./theme-picker";
import { usePopupMenu } from "./use-popup-menu";

export type MenuUser = {
  name: string;
  email: string;
  role: "admin" | "member";
};

export function AccountMenu({
  user,
  logoutUrl,
}: {
  user: MenuUser;
  logoutUrl?: string;
}) {
  const { open, setOpen, root, trigger } = usePopupMenu();

  async function signOut() {
    const { data } = await authClient.signOut({ disableRedirect: true });
    location.assign(data?.url ?? logoutUrl ?? "/sign-in");
  }

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-label="Account"
        data-tip="Your account, users and sign out"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="cursor-pointer rounded-full"
      >
        <Avatar person={user} />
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
          <ThemePicker />
          {user.role === "admin" && (
            <Link
              href="/settings"
              role="menuitem"
              className="menu-item"
              onClick={() => setOpen(false)}
            >
              <Icon name="settings" />
              Settings
            </Link>
          )}
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            onClick={signOut}
          >
            <Icon name="out" />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
