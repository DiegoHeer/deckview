"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icon";
import type { NavDir, RemoteEvent, SlideState } from "@/lib/remote/hub";
import { formatElapsed, type SlideLabel, slideLabel } from "./remote-view";
import { useWakeLock } from "./use-wake-lock";

type Link = "connecting" | "live" | "reconnecting";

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
  const [link, setLink] = useState<Link>("connecting");
  const [ended, setEnded] = useState(false);
  useWakeLock(!ended);

  useEffect(() => {
    if (ended) return;
    const key = encodeURIComponent(phoneKey);
    const stream = new EventSource(`/api/remote/${roomId}/phone?key=${key}`);
    stream.onopen = () => setLink("live");
    stream.onmessage = (e) => {
      const event = JSON.parse(e.data) as RemoteEvent;
      if (event.type === "slide") setSlide(event.slide);
      if (event.type === "ended") setEnded(true);
    };
    // A 404 (room gone) closes the stream for good; a network drop retries.
    stream.onerror = () => {
      if (stream.readyState === EventSource.CLOSED) setEnded(true);
      else setLink("reconnecting");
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

  const label = slideLabel(slide);
  const notes = slide?.notes?.trim();
  return (
    <main className="flex h-dvh flex-col">
      <TopBar title={title} link={link} />
      <p aria-live="polite" className="sr-only">
        {spoken(label)}
      </p>
      {notes ? (
        <div className="flex min-h-0 flex-1 flex-col gap-4 px-4 pt-5 pb-2">
          {label && <SlideNumber label={label} />}
          {label?.progress != null && <Progress value={label.progress} />}
          <section
            aria-label="Speaker notes"
            className="flex min-h-0 flex-1 flex-col gap-2"
          >
            <p className="text-[11px] font-semibold tracking-widest text-mu uppercase">
              Notes
            </p>
            <p className="min-h-0 flex-1 overflow-y-auto text-[19px] leading-normal whitespace-pre-wrap">
              {notes}
            </p>
          </section>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col px-4 pt-5 pb-2">
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1 overflow-hidden text-center">
            {label && <SlideNumber label={label} big />}
            <p className="mt-[min(16px,2dvh)] text-sm text-mu">
              No notes on this slide
            </p>
          </div>
          {label?.progress != null && <Progress value={label.progress} />}
        </div>
      )}
      <div className="grid h-[min(168px,28dvh)] min-h-14 flex-none grid-cols-[1fr_2fr] gap-2.5 px-4 pt-3 pb-[max(24px,env(safe-area-inset-bottom))] box-content">
        <NavButton dir="prev" onNav={nav} />
        <NavButton dir="next" onNav={nav} />
      </div>
    </main>
  );
}

function TopBar({ title, link }: { title: string; link: Link }) {
  const status = {
    connecting: { text: "Connecting…", dot: "bg-mu" },
    live: { text: "Connected", dot: "bg-ok" },
    reconnecting: { text: "Reconnecting…", dot: "bg-warn" },
  }[link];
  return (
    <header className="flex items-center gap-3 border-b border-bd px-4 py-3">
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[15px] font-semibold">{title}</h1>
        <p className="flex items-center gap-1.5 text-xs text-mu" role="status">
          <span
            aria-hidden="true"
            className={`size-2 flex-none rounded-full ${status.dot}`}
          />
          {status.text}
        </p>
      </div>
      <Elapsed />
    </header>
  );
}

// Counted on the phone from when this page opened; shown after mount only,
// so the server render and the first client render match.
function Elapsed() {
  const [start, setStart] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    const opened = Date.now();
    setStart(opened);
    setNow(opened);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (start === null) return null;
  return (
    <span className="font-mono text-[15px] text-mu">
      <span className="sr-only">Time presenting </span>
      {formatElapsed(now - start)}
    </span>
  );
}

function SlideNumber({ label, big }: { label: SlideLabel; big?: boolean }) {
  if (big) {
    return (
      <p className="flex flex-col items-center font-mono">
        <span className="text-[min(120px,18dvh)] leading-none font-semibold tracking-tighter">
          {label.number}
        </span>{" "}
        {label.total && (
          <span className="text-[22px] text-mu">{label.total}</span>
        )}
      </p>
    );
  }
  return (
    <p className="flex items-baseline gap-2.5 font-mono">
      <span className="text-[44px] leading-none font-semibold tracking-tight">
        {label.number}
      </span>{" "}
      {label.total && <span className="text-xl text-mu">{label.total}</span>}
    </p>
  );
}

function spoken(label: SlideLabel | null) {
  if (!label) return "";
  return label.total
    ? `Slide ${label.number} of ${label.total.slice(2)}`
    : label.number;
}

function Progress({ value }: { value: number }) {
  return (
    <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-bd">
      <div
        className="h-full bg-ac"
        style={{ width: `${Math.round(value * 100)}%` }}
      />
    </div>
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
  // Bold text, a chevron and a border carry it too: a browser dark mode may drop the fill.
  const look = next
    ? "border-[#93c5fd] bg-[#2563eb] text-2xl font-bold text-white"
    : "border-bd2 bg-sf2 text-[17px] font-semibold text-ink";
  return (
    <button
      type="button"
      className={`flex touch-manipulation items-center justify-center gap-2 rounded-2xl border select-none active:opacity-80 ${look}`}
      onClick={() => onNav(dir)}
    >
      {!next && <Icon name="l" />}
      {next ? "Next" : "Back"}
      {next && <Icon name="r" />}
    </button>
  );
}
