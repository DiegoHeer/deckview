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
  return {
    x: clampUnit((point.clientX - rect.left) / rect.width),
    y: clampUnit((point.clientY - rect.top) / rect.height),
  };
}

export function spotFromGesture(rect: Box, from: Point, to: Point): Mark {
  const start = fractionIn(rect, from);
  const moved = Math.hypot(
    to.clientX - from.clientX,
    to.clientY - from.clientY,
  );
  if (moved < DRAG_MIN_PX) {
    return {
      x: fourDecimals(start.x),
      y: fourDecimals(start.y),
      w: null,
      h: null,
    };
  }
  const end = fractionIn(rect, to);
  const x = Math.min(start.x, end.x);
  const y = Math.min(start.y, end.y);
  return {
    x: fourDecimals(x),
    y: fourDecimals(y),
    w: fourDecimals(Math.abs(end.x - start.x)),
    h: fourDecimals(Math.abs(end.y - start.y)),
  };
}
