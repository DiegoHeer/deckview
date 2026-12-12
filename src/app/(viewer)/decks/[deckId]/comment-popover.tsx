"use client";

import {
  type CSSProperties,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { Mark } from "@/lib/comments/gesture";
import {
  markEdges,
  type Placement,
  placeBox,
} from "@/lib/comments/popover-place";
import type { CommentChange } from "@/lib/comments/service";
import type { Draft } from "@/lib/comments/ui-rules";
import { CommentComposer } from "./comment-composer";
import type { RunChange } from "./comment-thread";
import { colourStyle } from "./pin-layer";

// The new-comment composer, beside its draft mark. It lives in the stage wrapper, not on
// the slide: the slide clips what sticks out of it.
export function CommentPopover({
  draft,
  wrap,
  version,
  guestEmail,
  colour,
  run,
  onDraftChange,
  onPosted,
  onCancel,
}: {
  draft: Draft;
  wrap: RefObject<HTMLElement | null>;
  version: number;
  guestEmail: string | null;
  colour: string | null;
  run: RunChange;
  onDraftChange: (body: string) => void;
  onPosted: () => void;
  onCancel: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const place = usePlacement(draft, wrap, box);

  const post = async (body: string) => {
    const { x, y, w, h, slideKey, slideIndex } = draft;
    const change: CommentChange = {
      kind: "thread",
      version,
      spot: { slideKey, slideIndex, x, y, w, h },
      body,
    };
    const saved = await run(change);
    if (saved) onPosted();
    return saved;
  };

  return (
    <div
      ref={box}
      className="cpop"
      role="dialog"
      aria-label="New comment"
      data-side={place?.side}
      style={{ ...placeStyle(place), ...colourStyle(colour) }}
    >
      <div className="cpop-who">
        <span className="cdot" />
        <b>You</b>
        {draft.slideIndex !== null && (
          <small>Slide {draft.slideIndex + 1}</small>
        )}
      </div>
      {guestEmail && <p className="cas">Commenting as {guestEmail}</p>}
      <CommentComposer
        initial={draft.body}
        onChange={onDraftChange}
        onSubmit={post}
        onCancel={onCancel}
      />
    </div>
  );
}

// Measured after layout, and again whenever the wrapper, the slide or the box changes size.
function usePlacement(
  mark: Mark,
  wrap: RefObject<HTMLElement | null>,
  box: RefObject<HTMLDivElement | null>,
): Placement | null {
  const [place, setPlace] = useState<Placement | null>(null);
  const { x, y, w, h } = mark;

  useLayoutEffect(() => {
    const frame = wrap.current;
    const self = box.current;
    const stage = frame?.querySelector<HTMLElement>(".stage");
    if (!frame || !self || !stage) return;
    const update = () => setPlace(measure(frame, stage, self, { x, y, w, h }));
    update();
    const observer = new ResizeObserver(update);
    for (const el of [frame, stage, self]) observer.observe(el);
    return () => observer.disconnect();
  }, [wrap, box, x, y, w, h]);

  return place;
}

function measure(
  frame: HTMLElement,
  stage: HTMLElement,
  self: HTMLElement,
  mark: Mark,
): Placement {
  const f = frame.getBoundingClientRect();
  const s = stage.getBoundingClientRect();
  const slide = {
    left: s.left - f.left,
    top: s.top - f.top,
    right: s.right - f.left,
    bottom: s.bottom - f.top,
  };
  return placeBox(
    markEdges(mark, slide),
    { width: self.offsetWidth, height: self.offsetHeight },
    { width: frame.clientWidth, height: frame.clientHeight },
  );
}

// Transparent until measured, so it never shows in the wrong spot first. Not
// visibility: hidden, which would refuse the textarea the focus it takes on mount.
function placeStyle(place: Placement | null): CSSProperties {
  if (!place) return { opacity: 0, pointerEvents: "none" };
  return {
    left: place.left,
    top: place.top,
    "--arrow": `${place.arrow}px`,
  } as CSSProperties;
}
