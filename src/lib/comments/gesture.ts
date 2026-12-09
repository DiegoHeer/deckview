export type Box = {
  left: number;
  top: number;
  width: number;
  height: number;
};
export type Point = { clientX: number; clientY: number };
export type Mark = { x: number; y: number; w: number | null; h: number | null };

export const DRAG_MIN_PX = 6;

const clampUnit = (n: number) => Math.min(1, Math.max(0, n));
const fourDecimals = (n: number) => Math.round(n * 1e4) / 1e4;

function fractionIn(rect: Box, point: Point) {
  if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
  return {
    x: clampUnit((point.clientX - rect.left) / rect.width),
    y: clampUnit((point.clientY - rect.top) / rect.height),
  };
}

function pinAt(start: { x: number; y: number }): Mark {
  return {
    x: fourDecimals(start.x),
    y: fourDecimals(start.y),
    w: null,
    h: null,
  };
}

export function spotFromGesture(rect: Box, from: Point, to: Point): Mark {
  const start = fractionIn(rect, from);
  const moved = Math.hypot(
    to.clientX - from.clientX,
    to.clientY - from.clientY,
  );
  if (moved < DRAG_MIN_PX) return pinAt(start);
  const end = fractionIn(rect, to);
  const w = fourDecimals(Math.abs(end.x - start.x));
  const h = fourDecimals(Math.abs(end.y - start.y));
  if (w === 0 || h === 0) return pinAt(start);
  return {
    x: fourDecimals(Math.min(start.x, end.x)),
    y: fourDecimals(Math.min(start.y, end.y)),
    w,
    h,
  };
}
