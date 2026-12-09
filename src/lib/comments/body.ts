export const MAX_BODY = 2000;

export function cleanBody(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const body = input.trim();
  return body.length >= 1 && body.length <= MAX_BODY ? body : null;
}

const inUnitRange = (n: unknown): n is number =>
  typeof n === "number" && n >= 0 && n <= 1;

export function cleanSpot(
  x: unknown,
  y: unknown,
): { x: number; y: number } | null {
  return inUnitRange(x) && inUnitRange(y) ? { x, y } : null;
}
