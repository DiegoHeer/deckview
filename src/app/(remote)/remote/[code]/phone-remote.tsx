"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icon";
import type { NavDir, RemoteEvent, SlideState } from "@/lib/remote/hub";
import { holdHintSeen, markHoldHintSeen } from "./hold-hint";
import {
  canJump,
  formatElapsed,
  type SlideLabel,
  slideLabel,
} from "./remote-view";
import { useHold } from "./use-hold";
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
  // Hidden until mounted, so the server render and the first client render match.
  const [hintSeen, setHintSeen] = useState(true);
  useWakeLock(!ended);
  useEffect(() => setHintSeen(holdHintSeen()), []);
  const onJumped = useCallback(() => {
    markHoldHintSeen();
    setHintSeen(true);
  }, []);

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
        if (response.status === 404) setEnded(true);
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
      {!hintSeen && (
        <p className="flex flex-none items-center justify-center gap-1.5 px-4 pt-3 text-xs text-mu">
          <Icon name="clock" size={14} />
          Hold to jump to the start or end
        </p>
      )}
      <div className="grid h-[min(168px,28dvh)] min-h-14 flex-none grid-cols-[1fr_2fr] gap-2.5 px-4 pt-3 pb-[max(24px,env(safe-area-inset-bottom))] box-content">
        <NavButton dir="prev" slide={slide} onNav={nav} onJumped={onJumped} />
        <NavButton dir="next" slide={slide} onNav={nav} onJumped={onJumped} />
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

// A tap moves one slide. A hold fills the button like a progress bar, then
// jumps to the first or last slide.
function NavButton({
  dir,
  slide,
  onNav,
  onJumped,
}: {
  dir: "prev" | "next";
  slide: SlideState | null;
  onNav: (dir: NavDir) => void;
  onJumped: () => void;
}) {
  const next = dir === "next";
  const hold = useHold({
    enabled: canJump(slide, dir),
    onTap: () => onNav(dir),
    onJump: () => {
      onNav(next ? "end" : "start");
      onJumped();
    },
  });
  const filling = hold.progress !== null;
  // Bold text, a chevron and a border carry it too: a browser dark mode may drop the fill.
  const look = next
    ? "border-[#93c5fd] bg-[#2563eb] text-2xl font-bold text-white"
    : "border-bd2 bg-sf2 text-[17px] font-semibold text-ink";
  const fillLook = next
    ? "bg-[#dbeafe] text-[#1e3a8a]"
    : "bg-[#2563eb] text-white";
  // Back fills from the right edge, Next from the left.
  const rest = (1 - (hold.progress ?? 0)) * 100;
  const clip = next ? `inset(0 ${rest}% 0 0)` : `inset(0 0 0 ${rest}%)`;
  return (
    <button
      type="button"
      aria-label={next ? "Next" : "Back"}
      className={`relative flex touch-none items-center justify-center gap-2 overflow-hidden rounded-2xl border select-none [-webkit-touch-callout:none] ${filling ? "" : "active:opacity-80"} ${look} ${hold.flash ? "animate-[dv-flash_0.4s_ease-out]" : ""}`}
      // Pointers step through the hold; Enter or Space on the button still steps here.
      onClick={(e) => e.detail === 0 && onNav(dir)}
      {...hold.handlers}
    >
      <NavLabel next={next} filling={filling} />
      {filling && (
        <span
          aria-hidden="true"
          className={`absolute inset-0 flex items-center justify-center gap-2 ${fillLook}`}
          style={{ clipPath: clip }}
        >
          <NavLabel next={next} filling />
        </span>
      )}
    </button>
  );
}

function NavLabel({ next, filling }: { next: boolean; filling: boolean }) {
  const text = filling ? (next ? "End" : "Start") : next ? "Next" : "Back";
  const icon = filling ? (next ? "last" : "first") : next ? "r" : "l";
  return (
    <>
      {!next && <Icon name={icon} />}
      {text}
      {next && <Icon name={icon} />}
    </>
  );
}
