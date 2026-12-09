"use client";

import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import type { ThreadView } from "@/db/comments";
import { type Mark, type Point, spotFromGesture } from "@/lib/comments/gesture";

type Area = Mark & { w: number; h: number };

const PIN_TARGET = ".pin, .carea, .pins.placing";
const SLIDE_CENTRE: Mark = { x: 0.5, y: 0.5, w: null, h: null };
// A pin is drawn above its spot; near the top edge it would leave the slide, so it hangs below.
const LOW_EDGE = 0.2;

// Touches on a comment, or anywhere while placing, belong to the pin layer, not the slide.
export function isPinTouch(target: EventTarget | null): boolean {
  return closestIn(target, PIN_TARGET);
}

function closestIn(target: EventTarget | null, selector: string): boolean {
  const el = target as Pick<Element, "closest"> | null;
  return !!el?.closest?.(selector);
}

const isArea = (mark: Mark): mark is Area => mark.w !== null && mark.h !== null;

function areaUnder(target: EventTarget | null): string | null {
  const el = target as Pick<Element, "closest"> | null;
  return el?.closest?.<HTMLElement>(".carea")?.dataset.thread ?? null;
}

// Later marks draw on top: big areas go first so they never cover a smaller area or a pin.
export function bigAreasFirst<T extends Mark>(threads: T[]): T[] {
  const size = (mark: Mark) => (isArea(mark) ? mark.w * mark.h : 0);
  return threads
    .map((thread, order) => ({ thread, order }))
    .sort((a, b) => size(b.thread) - size(a.thread) || a.order - b.order)
    .map(({ thread }) => thread);
}

const percent = (fraction: number) => `${fraction * 100}%`;

export function areaStyle(area: Area): CSSProperties {
  return {
    left: percent(area.x),
    top: percent(area.y),
    width: percent(area.w),
    height: percent(area.h),
  };
}

const pointStyle = (mark: Mark): CSSProperties => ({
  left: percent(mark.x),
  top: percent(mark.y),
});

export function colourStyle(thread: Pick<ThreadView, "colour">): CSSProperties {
  return { "--pc": thread.colour } as CSSProperties;
}

const writerStyle = (colour: string | null): CSSProperties =>
  colour ? colourStyle({ colour }) : {};

export function PinLayer({
  threads,
  active,
  placing,
  draft,
  colour,
  onPick,
  onPlace,
}: {
  threads: ThreadView[];
  active: string | null;
  placing: boolean;
  draft: Mark | null;
  // The writer's colour for the draft and the box being drawn; the accent when unknown.
  colour: string | null;
  onPick: (id: string) => void;
  onPlace: (mark: Mark) => void;
}) {
  const gesture = useGesture(placing, onPlace, onPick);

  const placeAtCentre = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Enter" || e.target !== e.currentTarget) return;
    e.preventDefault();
    onPlace(SLIDE_CENTRE);
  };

  return (
    <div
      className={placing ? "pins placing" : "pins"}
      {...(placing && {
        role: "application",
        tabIndex: 0,
        "aria-label":
          "Comment layer: click a spot or drag an area. Enter comments on the slide centre.",
        onKeyDown: placeAtCentre,
        ...gesture.handlers,
      })}
    >
      {bigAreasFirst(threads).map((thread) => (
        <CommentMark
          key={thread.id}
          thread={thread}
          active={active}
          onPick={onPick}
        />
      ))}
      {draft && <DraftMark mark={draft} colour={colour} />}
      {gesture.preview && (
        <span
          className="carea preview"
          style={{ ...areaStyle(gesture.preview), ...writerStyle(colour) }}
          aria-hidden="true"
        />
      )}
    </div>
  );
}

// Pointer events give mouse and touch the same gesture: a short press drops a pin, a drag draws an area.
// Only the pointer that started it counts, so a second finger cannot take over a drag.
// A press on an area opens its thread, unless it turns into a drag: then it draws a new area inside.
function useGesture(
  placing: boolean,
  onPlace: (mark: Mark) => void,
  onPick: (id: string) => void,
) {
  const start = useRef<
    (Point & { pointerId: number; onArea: string | null }) | null
  >(null);
  const [preview, setPreview] = useState<Area | null>(null);

  const end = useCallback(() => {
    start.current = null;
    setPreview(null);
  }, []);

  useEffect(() => {
    if (!placing) end();
  }, [placing, end]);

  const endFor = (e: PointerEvent<HTMLDivElement>) => {
    if (start.current?.pointerId === e.pointerId) end();
  };

  // The mark so far, or null for a pointer that did not start the gesture.
  const markOf = (e: PointerEvent<HTMLDivElement>) => {
    const from = start.current;
    if (from?.pointerId !== e.pointerId) return null;
    return spotFromGesture(e.currentTarget.getBoundingClientRect(), from, e);
  };

  const handlers = {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      if (start.current || e.button !== 0) return;
      const area = areaUnder(e.target);
      if (!area && closestIn(e.target, ".pin")) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      start.current = {
        pointerId: e.pointerId,
        clientX: e.clientX,
        clientY: e.clientY,
        onArea: area,
      };
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      const mark = markOf(e);
      if (mark) setPreview(isArea(mark) ? mark : null);
    },
    onPointerUp: (e: PointerEvent<HTMLDivElement>) => {
      const mark = markOf(e);
      const onArea = start.current?.onArea ?? null;
      if (!mark) return;
      end();
      if (onArea && !isArea(mark)) onPick(onArea);
      else onPlace(mark);
    },
    onPointerCancel: endFor,
    // The browser can drop the capture mid-drag; without this the next press is ignored.
    onLostPointerCapture: endFor,
  };

  return { preview, handlers };
}

function CommentMark({
  thread,
  active,
  onPick,
}: {
  thread: ThreadView;
  active: string | null;
  onPick: (id: string) => void;
}) {
  const number = <span>{thread.number}</span>;
  const area = isArea(thread);
  const place = area ? areaStyle(thread) : pointStyle(thread);
  return (
    <button
      type="button"
      className={area ? areaClass(thread, active) : pinClass(thread, active)}
      style={{ ...place, ...colourStyle(thread) }}
      aria-label={`Comment ${thread.number}`}
      data-thread={area ? thread.id : undefined}
      onClick={() => onPick(thread.id)}
    >
      {area ? (
        <span className={pinClass(thread, active)}>{number}</span>
      ) : (
        number
      )}
    </button>
  );
}

function DraftMark({ mark, colour }: { mark: Mark; colour: string | null }) {
  const pin = mark.y < LOW_EDGE ? "pin on draft low" : "pin on draft";
  const plus = <span>+</span>;
  if (!isArea(mark)) {
    return (
      <span
        className={pin}
        style={{ ...pointStyle(mark), ...writerStyle(colour) }}
        aria-hidden="true"
      >
        {plus}
      </span>
    );
  }
  return (
    <span
      className="carea on draft"
      style={{ ...areaStyle(mark), ...writerStyle(colour) }}
      aria-hidden="true"
    >
      <span className={pin}>{plus}</span>
    </span>
  );
}

function areaClass(
  thread: Pick<ThreadView, "id" | "resolved">,
  active: string | null,
) {
  const classes = ["carea"];
  if (thread.resolved) classes.push("resolved");
  if (thread.id === active) classes.push("on");
  return classes.join(" ");
}

export function pinClass(
  thread: Pick<ThreadView, "id" | "resolved" | "y">,
  active: string | null,
) {
  const classes = ["pin"];
  if (thread.y < LOW_EDGE) classes.push("low");
  if (thread.resolved) classes.push("resolved");
  if (thread.id === active) classes.push("on");
  return classes.join(" ");
}
