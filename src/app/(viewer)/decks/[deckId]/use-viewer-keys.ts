"use client";

import { useEffect } from "react";
import { isNavDir } from "@/lib/nav-dir";
import { type ViewerKeyAction, viewerKeyAction } from "@/lib/viewer-keys";

export function useViewerKeys(onAction: (action: ViewerKeyAction) => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement;
      // Keys in the version menu or a dialog belong to them, not to the deck.
      if (target.closest('[role="menu"], dialog[open]')) return;
      // Space on a focused button or link presses it; leave that alone.
      if (e.key === " " && target.closest("button, a")) return;
      // Home and End scroll the comments list or move in a list box; leave them there.
      const jumpKey = e.key === "Home" || e.key === "End";
      if (jumpKey && target.closest('.cpanel, [role="listbox"]')) return;
      const inTabList = !!target.closest('[role="tablist"]');
      const action = viewerKeyAction(e.key, target.tagName, inTabList);
      if (!action) return;
      if (isNavDir(action)) e.preventDefault();
      onAction(action);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onAction]);
}
