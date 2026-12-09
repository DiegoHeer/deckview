export const HOLD_MS = 1500;
// A normal tap shows no fill.
export const SHOW_AFTER_MS = 300;

export function holdProgress(elapsedMs: number): number | null {
  if (elapsedMs < SHOW_AFTER_MS) return null;
  const share = (elapsedMs - SHOW_AFTER_MS) / (HOLD_MS - SHOW_AFTER_MS);
  return Math.min(1, Math.max(0, share));
}

export type HoldEnd = "tap" | "jump" | "cancel";

// After a jump the release does nothing more.
export function holdEnd(event: "up" | "cancel", jumped: boolean): HoldEnd {
  if (jumped) return "jump";
  return event === "cancel" ? "cancel" : "tap";
}
