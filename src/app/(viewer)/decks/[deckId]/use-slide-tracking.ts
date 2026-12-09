import { useEffect, useRef } from "react";
import {
  type ClockPart,
  createSlideClock,
  HEARTBEAT_MS,
} from "@/lib/slide-clock";
import { endVisit, settleVisit, startVisit } from "@/lib/visit-ready";
import type { SlideInfo } from "./viewer-footer";

type Clock = ReturnType<typeof createSlideClock>;

// Public links only (name set): starts a visit, then reports the time on each
// slide. Every failure is silent: tracking must never get in the viewer's way.
export function useSlideTracking(
  name: string | undefined,
  version: number,
  slide: SlideInfo | null,
): void {
  const clock = useRef<Clock | null>(null);

  useEffect(() => {
    if (!name) return;
    const tracker = startTracker(name);
    clock.current = tracker.clock;
    return () => {
      clock.current = null;
      tracker.stop();
    };
  }, [name]);

  const key = slide?.key;
  const index = slide?.index;
  const count = slide?.count;
  useEffect(() => {
    clock.current?.show(
      key === undefined ? null : { key, index, count },
      version,
    );
  }, [key, index, count, version]);
}

function startTracker(name: string) {
  let visit: string | null = null;
  let failed = false;
  const waiting: ClockPart[] = [];

  const post = (part: ClockPart) => {
    const { key, index, count } = part.slide;
    const event = {
      visit,
      version: part.version,
      slide: key,
      index,
      count,
      ms: part.ms,
    };
    navigator.sendBeacon(`/s/${name}/track`, JSON.stringify(event));
  };
  const clock = createSlideClock((part) => {
    if (visit) post(part);
    else if (!failed) waiting.push(part);
  }, Date.now);

  startVisit(name);
  fetch(`/s/${name}/visit`, { method: "POST" })
    .then((res) => (res.ok ? res.json() : null))
    .then((body: { visit?: string } | null) => {
      if (!body?.visit) throw new Error("no visit");
      visit = body.visit;
      for (const part of waiting.splice(0)) post(part);
    })
    .catch(() => {
      failed = true;
      waiting.length = 0;
    })
    .finally(() => settleVisit(name));

  const onVisibility = () =>
    document.visibilityState === "visible" ? clock.unhide() : clock.hide();
  const timer = setInterval(clock.flush, HEARTBEAT_MS);
  onVisibility();
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", clock.flush);

  return {
    clock,
    stop() {
      clock.flush();
      clearInterval(timer);
      endVisit(name);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", clock.flush);
    },
  };
}
