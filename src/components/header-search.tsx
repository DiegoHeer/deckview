"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./icon";

export function HeaderSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const query = useSearchParams().get("q") ?? "";
  const [value, setValue] = useState(query);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => setValue(query), [query]);

  useEffect(() => {
    const focusOnShortcut = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      input.current?.focus();
    };
    document.addEventListener("keydown", focusOnShortcut);
    return () => document.removeEventListener("keydown", focusOnShortcut);
  }, []);

  function search(next: string) {
    setValue(next);
    const url = next ? `/?q=${encodeURIComponent(next)}` : "/";
    // On the workspace only the URL changes; the list filters in the browser.
    if (pathname === "/") window.history.replaceState(null, "", url);
    else router.push(url);
  }

  return (
    <label className="relative w-full max-w-[360px] max-[640px]:hidden">
      <span className="absolute top-2.5 left-2.5 text-mu">
        <Icon name="search" />
      </span>
      <input
        ref={input}
        type="search"
        className="inp pr-11 pl-8 text-sm"
        placeholder="Search decks"
        aria-label="Search decks"
        title="Search by deck name"
        value={value}
        onChange={(e) => search(e.target.value)}
      />
      <kbd className="absolute top-2 right-2 rounded border border-bd px-1.5 font-mono text-xs text-mu">
        ⌘K
      </kbd>
    </label>
  );
}
