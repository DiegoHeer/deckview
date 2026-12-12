import type { Mark } from "./gesture";

export type Edges = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};
export type Size = { width: number; height: number };
export type Side = "right" | "left" | "below" | "above";
// arrow: offset along the box edge that faces the mark, from its top (right/left) or left (below/above).
export type Placement = {
  side: Side;
  left: number;
  top: number;
  arrow: number;
};

// A pin is drawn above its spot; near the top edge it would leave the slide, so it hangs below.
export const PIN_LOW_EDGE = 0.2;

const PIN_HALF_WIDTH = 14;
const PIN_HEIGHT = 38;
const GAP = 12;
const INSET = 8;
const ARROW_MARGIN = 12;
// Beside a tall area the arrow points near its top, where its marker sits.
const ARROW_REACH = 18;
const TOP_NUDGE = 10;

const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(n, max));

// The mark's drawn box, in the same pixels as the stage box it sits in.
export function markEdges(mark: Mark, stage: Edges): Edges {
  const x = stage.left + mark.x * (stage.right - stage.left);
  const y = stage.top + mark.y * (stage.bottom - stage.top);
  if (mark.w !== null && mark.h !== null) {
    return {
      left: x,
      top: y,
      right: x + mark.w * (stage.right - stage.left),
      bottom: y + mark.h * (stage.bottom - stage.top),
    };
  }
  const left = x - PIN_HALF_WIDTH;
  const right = x + PIN_HALF_WIDTH;
  return mark.y < PIN_LOW_EDGE
    ? { left, right, top: y, bottom: y + PIN_HEIGHT }
    : { left, right, top: y - PIN_HEIGHT, bottom: y };
}

// Beside the mark (right first, then left); with no room on either side, below or above it.
export function placeBox(mark: Edges, box: Size, frame: Size): Placement {
  const right = mark.right + GAP;
  const left = mark.left - GAP - box.width;
  if (right + box.width <= frame.width - INSET) return beside("right", right);
  if (left >= INSET) return beside("left", left);
  return underOrOver();

  function beside(side: Side, x: number): Placement {
    const lowest = Math.max(INSET, frame.height - box.height - INSET);
    const top = clamp(mark.top - TOP_NUDGE, INSET, lowest);
    const aim = Math.min((mark.top + mark.bottom) / 2, mark.top + ARROW_REACH);
    const arrow = clamp(aim - top, ARROW_MARGIN, box.height - ARROW_MARGIN);
    return { side, left: x, top, arrow };
  }

  function underOrOver(): Placement {
    const x = clamp(mark.left, INSET, frame.width - box.width - INSET);
    const below = mark.bottom + GAP;
    const above = mark.top - GAP - box.height;
    const fitsBelow = below + box.height <= frame.height - INSET;
    const fitsAbove = above >= INSET;
    // Fits neither way (a small phone screen): open toward the roomier side, kept in the frame.
    const roomierBelow = frame.height - mark.bottom >= mark.top;
    const goBelow = fitsBelow || (!fitsAbove && roomierBelow);
    const lowest = Math.max(INSET, frame.height - box.height - INSET);
    const top = clamp(goBelow ? below : above, INSET, lowest);
    const aim = (mark.left + mark.right) / 2 - x;
    const arrow = clamp(aim, ARROW_MARGIN, box.width - ARROW_MARGIN);
    return { side: goBelow ? "below" : "above", left: x, top, arrow };
  }
}
