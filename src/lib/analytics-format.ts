import type { DeckAccess } from "@/db/decks";

export function canSeeAnalytics(access: DeckAccess | null): boolean {
  return access === "owner" || access === "upload";
}

// 45s, 8m 10s (4m 02s), 14m (from 10 minutes, seconds drop), 1h 05m.
export function formatDuration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes >= 60) {
    const rest = String(minutes % 60).padStart(2, "0");
    return `${Math.floor(minutes / 60)}h ${rest}m`;
  }
  const rest = String(seconds % 60).padStart(2, "0");
  return minutes >= 10 ? `${minutes}m` : `${minutes}m ${rest}s`;
}

// m:ss per slide; a dash for a slide never seen.
export function formatSlideTime(ms: number): string {
  if (ms <= 0) return "—";
  const seconds = Math.max(1, Math.round(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export type SlideTotal = {
  key: string;
  index: number | null;
  ms: number;
  comments?: number;
  threadId?: string | null;
};

// The slides to draw: whole-deck time ("") left out, and for a deck with a
// known count, a "#<n>" row with no time for every index nobody saw.
export function listSlides(
  slides: SlideTotal[],
  count: number | null,
): SlideTotal[] {
  const real = slides.filter((s) => s.key !== "");
  if (count === null) return real;
  const seen = new Set(real.map((s) => s.index));
  const unseen = Array.from({ length: count }, (_, index) => index)
    .filter((index) => !seen.has(index))
    .map((index) => ({ key: `#${index}`, index, ms: 0 }));
  return [...real, ...unseen].sort(
    (a, b) =>
      (a.index ?? Number.MAX_SAFE_INTEGER) -
        (b.index ?? Number.MAX_SAFE_INTEGER) || a.key.localeCompare(b.key),
  );
}

export type DayBucket = { day: Date; customer: number; team: number };

// The last `days` local days up to and with today, oldest first.
export function bucketByDay(
  times: { at: Date; team: boolean }[],
  days: number,
  today: Date,
): DayBucket[] {
  const buckets = Array.from({ length: days }, (_, i) => ({
    day: new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - (days - 1 - i),
    ),
    customer: 0,
    team: 0,
  }));
  const byDay = new Map(buckets.map((b) => [b.day.toDateString(), b]));
  for (const { at, team } of times) {
    const bucket = byDay.get(at.toDateString());
    if (!bucket) continue;
    if (team) bucket.team++;
    else bucket.customer++;
  }
  return buckets;
}
