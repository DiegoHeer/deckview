"use client";

import { useId } from "react";
import { nextIndex } from "@/lib/roving";

// ARIA tabs: one tab in the Tab order, arrow keys, Home and End select the others.
export function useTabs<T extends string>(current: T) {
  const base = useId();
  const tabId = (tab: T) => `${base}-tab-${tab}`;
  const panelId = `${base}-panel`;
  return {
    tab: (tab: T) => ({
      role: "tab",
      id: tabId(tab),
      "aria-selected": tab === current,
      "aria-controls": panelId,
      tabIndex: tab === current ? 0 : -1,
    }),
    panel: {
      role: "tabpanel",
      id: panelId,
      "aria-labelledby": tabId(current),
    },
  } as const;
}

export function TabList({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  function move(e: React.KeyboardEvent<HTMLDivElement>) {
    const tabs = [
      ...e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'),
    ];
    const current = tabs.indexOf(document.activeElement as HTMLElement);
    const next = nextIndex(current, tabs.length, e.key);
    if (next === null) return;
    e.preventDefault();
    tabs[next].focus();
    tabs[next].click();
  }
  return (
    <div className="tabs" role="tablist" aria-label={label} onKeyDown={move}>
      {children}
    </div>
  );
}
