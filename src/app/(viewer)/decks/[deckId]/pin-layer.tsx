"use client";

import type { MouseEvent } from "react";
import type { ThreadView } from "@/db/comments";

type Spot = { x: number; y: number };
type Box = { left: number; top: number; width: number; height: number };

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const fourDecimals = (value: number) => Math.round(value * 10_000) / 10_000;
const fraction = (offset: number, size: number) =>
  fourDecimals(clamp01(offset / size));

export function spotFromClick(
  rect: Box,
  clientX: number,
  clientY: number,
): Spot {
  return {
    x: fraction(clientX - rect.left, rect.width),
    y: fraction(clientY - rect.top, rect.height),
  };
}

const PIN_TARGET = ".pin, .pins.placing";
// A pin is drawn above its spot; near the top edge it would leave the slide, so it hangs below.
const LOW_EDGE = 0.2;

// Touches on a pin, or anywhere while placing, belong to the pin layer, not the slide.
export function isPinTouch(target: EventTarget | null): boolean {
  const el = target as Pick<Element, "closest"> | null;
  return !!el?.closest?.(PIN_TARGET);
}

export function PinLayer({
  threads,
  active,
  placing,
  draft,
  onPick,
  onPlace,
}: {
  threads: ThreadView[];
  active: string | null;
  placing: boolean;
  draft: Spot | null;
  onPick: (id: string) => void;
  onPlace: (spot: Spot) => void;
}) {
  const place = (e: MouseEvent<HTMLDivElement>) => {
    if (!placing) return;
    onPlace(
      spotFromClick(
        e.currentTarget.getBoundingClientRect(),
        e.clientX,
        e.clientY,
      ),
    );
  };

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: placing is pointer-only; the panel offers the keyboard path
    // biome-ignore lint/a11y/noStaticElementInteractions: a click target only while placing
    <div className={placing ? "pins placing" : "pins"} onClick={place}>
      {threads.map((thread) => (
        <button
          key={thread.id}
          type="button"
          className={pinClass(thread, active)}
          style={{ left: `${thread.x * 100}%`, top: `${thread.y * 100}%` }}
          aria-label={`Comment ${thread.number}`}
          onClick={(e) => {
            e.stopPropagation();
            onPick(thread.id);
          }}
        >
          <span>{thread.number}</span>
        </button>
      ))}
      {draft && (
        <span
          className={draft.y < LOW_EDGE ? "pin on draft low" : "pin on draft"}
          style={{ left: `${draft.x * 100}%`, top: `${draft.y * 100}%` }}
          aria-hidden="true"
        >
          <span>+</span>
        </span>
      )}
    </div>
  );
}

export function pinClass(
  thread: Pick<ThreadView, "id" | "guest" | "resolved" | "y">,
  active: string | null,
) {
  const classes = ["pin"];
  if (thread.y < LOW_EDGE) classes.push("low");
  if (thread.guest) classes.push("guest");
  if (thread.resolved) classes.push("resolved");
  if (thread.id === active) classes.push("on");
  return classes.join(" ");
}
