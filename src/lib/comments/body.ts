export const MAX_BODY = 2000;

export function cleanBody(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const body = input.trim();
  return body.length >= 1 && body.length <= MAX_BODY ? body : null;
}

const inUnitRange = (n: unknown): n is number =>
  typeof n === "number" && n >= 0 && n <= 1;

const isSize = (n: unknown): n is number =>
  typeof n === "number" && n > 0 && n <= 1;

const OVERFLOW_TOLERANCE = 1.0001;

type CleanSpot = { x: number; y: number; w: number | null; h: number | null };

export function cleanSpot(
  x: unknown,
  y: unknown,
  w: unknown = null,
  h: unknown = null,
): CleanSpot | null {
  if (!inUnitRange(x) || !inUnitRange(y)) return null;
  if (w === null && h === null) return { x, y, w: null, h: null };
  const fits =
    isSize(w) &&
    isSize(h) &&
    x + w <= OVERFLOW_TOLERANCE &&
    y + h <= OVERFLOW_TOLERANCE;
  return fits ? { x, y, w, h } : null;
}
