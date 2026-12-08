// Two-word link names are easy to guess, so unknown /s/* names are limited
// per IP. In memory: DeckView runs as one container.

export const LINK_MISS_LIMIT = 20;
export const LINK_MISS_WINDOW_MS = 3_600_000;
const MAX_TRACKED_IPS = 10_000;

// On globalThis so the proxy and the page share one store, even if the
// bundler loads this module twice.
const store = globalThis as typeof globalThis & {
  __deckviewLinkMisses?: Map<string, number[]>;
};

function misses(): Map<string, number[]> {
  store.__deckviewLinkMisses ??= new Map();
  return store.__deckviewLinkMisses;
}

export function recordLinkMiss(ip: string, now = Date.now()): void {
  const map = misses();
  if (!map.has(ip) && map.size >= MAX_TRACKED_IPS) prune(now);
  map.set(ip, [...recent(ip, now), now]);
}

export function isLinkLimited(ip: string, now = Date.now()): boolean {
  return recent(ip, now).length > LINK_MISS_LIMIT;
}

// The last entry comes from the nearest proxy, or from Next itself (it fills
// the header from the socket): earlier entries are whatever the client sent.
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "local";
}

export function resetLinkMisses(): void {
  misses().clear();
}

function recent(ip: string, now: number): number[] {
  const times = misses().get(ip) ?? [];
  return times.filter((t) => now - t <= LINK_MISS_WINDOW_MS);
}

function prune(now: number): void {
  for (const ip of misses().keys()) {
    if (recent(ip, now).length === 0) misses().delete(ip);
  }
}
