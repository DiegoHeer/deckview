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

  const urlFor = (text: string) =>
    text ? `/?q=${encodeURIComponent(text)}` : "/";

  // On the workspace each key only changes the URL; the list filters in the
  // browser. Elsewhere Enter goes to the workspace, once.
  function type(next: string) {
    setValue(next);
    if (pathname === "/") window.history.replaceState(null, "", urlFor(next));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pathname !== "/") router.push(urlFor(value));
  }

  return (
    <form
      onSubmit={submit}
      className="relative w-full max-w-[360px] max-[640px]:hidden"
    >
      <span className="absolute top-2.5 left-2.5 text-mu">
        <Icon name="search" />
      </span>
      <input
        ref={input}
        type="search"
        className="inp pr-11 pl-8 text-sm"
        placeholder="Search decks"
        aria-label="Search decks"
        data-tip="Search by deck name"
        data-k="⌘K"
        value={value}
        onChange={(e) => type(e.target.value)}
      />
      <kbd className="absolute top-2 right-2 rounded border border-bd px-1.5 font-mono text-xs text-mu">
        ⌘K
      </kbd>
    </form>
  );
}
