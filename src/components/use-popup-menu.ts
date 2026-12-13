"use client";

import { useEffect, useRef, useState } from "react";
import { nextIndex } from "@/lib/roving";

// Open/close state for a small menu: focus goes to the first item on open, the
// arrow keys, Home and End move between items, a click outside, Tab or Escape
// closes it, and Escape returns focus to the trigger.
export function usePopupMenu() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const items = () => [
      ...(root.current?.querySelectorAll<HTMLElement>(
        ':is([role="menuitem"], [role="menuitemradio"]):not(:disabled)',
      ) ?? []),
    ];
    items()[0]?.focus();
    const clickOutside = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
        return;
      }
      if (e.key === "Tab") return setOpen(false);
      const list = items();
      const current = list.indexOf(document.activeElement as HTMLElement);
      const next = nextIndex(current, list.length, e.key);
      if (next === null) return;
      e.preventDefault();
      list[next].focus();
    };
    document.addEventListener("mousedown", clickOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", clickOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return { open, setOpen, root, trigger };
}
