"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icon";
import type { NavDir, RemoteEvent, SlideState } from "@/lib/remote/hub";
import { useWakeLock } from "./use-wake-lock";

export function PhoneRemote({
  roomId,
  phoneKey,
  title,
}: {
  roomId: string;
  phoneKey: string;
  title: string;
}) {
  const [slide, setSlide] = useState<SlideState | null>(null);
  const [ended, setEnded] = useState(false);
  useWakeLock(!ended);

  useEffect(() => {
    if (ended) return;
    const key = encodeURIComponent(phoneKey);
    const stream = new EventSource(`/api/remote/${roomId}/phone?key=${key}`);
    stream.onmessage = (e) => {
      const event = JSON.parse(e.data) as RemoteEvent;
      if (event.type === "slide") setSlide(event.slide);
      if (event.type === "ended") setEnded(true);
    };
    // A 404 (room gone) closes the stream for good; a network drop retries.
    stream.onerror = () => {
      if (stream.readyState === EventSource.CLOSED) setEnded(true);
    };
    return () => stream.close();
  }, [roomId, phoneKey, ended]);

  const nav = useCallback(
    async (dir: NavDir) => {
      navigator.vibrate?.(10);
      try {
        const response = await fetch(`/api/remote/${roomId}/nav`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ key: phoneKey, dir }),
        });
        if (response.status === 404 || response.status === 401) setEnded(true);
      } catch {
        // Offline for a moment: the next tap tries again.
      }
    },
    [roomId, phoneKey],
  );

  if (ended) {
    return (
      <main className="m-auto flex max-w-sm flex-col gap-2 p-6 text-center">
        <h1 className="text-lg font-semibold">Remote ended</h1>
        <p className="text-mu">Scan the code on the screen again.</p>
      </main>
    );
  }

  const count = slide?.count;
  return (
    <main className="flex flex-1 flex-col">
      <header className="flex items-baseline gap-3 border-b border-bd px-4 py-3">
        <h1 className="min-w-0 flex-1 truncate font-semibold">{title}</h1>
        {count !== undefined && (
          <span className="font-mono text-sm text-mu" aria-live="polite">
            {(slide?.index ?? 0) + 1} / {count}
          </span>
        )}
      </header>
      <section
        aria-label="Speaker notes"
        className="flex-1 overflow-y-auto px-4 py-3 whitespace-pre-wrap"
      >
        {slide?.notes}
      </section>
      <div className="grid h-[40dvh] grid-cols-2 gap-2 p-2">
        <NavButton dir="prev" onNav={nav} />
        <NavButton dir="next" onNav={nav} />
      </div>
    </main>
  );
}

function NavButton({
  dir,
  onNav,
}: {
  dir: NavDir;
  onNav: (dir: NavDir) => void;
}) {
  const next = dir === "next";
  return (
    <button
      type="button"
      className={`flex items-center justify-center gap-2 rounded-xl text-lg font-semibold select-none ${
        next ? "bg-ac text-white" : "border border-bd bg-bg text-ink"
      }`}
      onClick={() => onNav(dir)}
    >
      {!next && <Icon name="l" />}
      {next ? "Next" : "Back"}
      {next && <Icon name="r" />}
    </button>
  );
}
