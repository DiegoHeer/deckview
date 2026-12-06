export type Point = { x: number; y: number };
export type TouchAction = "next" | "prev" | "tap";

// Same numbers as the nav script in HTML decks, so both feel the same.
const SWIPE_PX = 40;
const TAP_PX = 10;

// x values are relative to the left edge of an element `width` wide.
export function touchAction(
  start: Point,
  end: Point,
  width: number,
): TouchAction | null {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) {
    return dx < 0 ? "next" : "prev";
  }
  if (Math.abs(dx) >= TAP_PX || Math.abs(dy) >= TAP_PX) return null;
  const x = end.x / width;
  if (x < 0.3) return "prev";
  if (x > 0.7) return "next";
  return "tap";
}
