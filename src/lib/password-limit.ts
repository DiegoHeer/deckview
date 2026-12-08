// Wrong link passwords are limited per IP and per link, so nobody can guess
// a password by trying many. In memory: DeckView runs as one container.

export const PASSWORD_MISS_LIMIT = 10;
export const PASSWORD_MISS_WINDOW_MS = 3_600_000;
export const MAX_TRACKED_KEYS = 10_000;

// On globalThis so every module copy the bundler makes shares one store.
const store = globalThis as typeof globalThis & {
  __deckviewPasswordMisses?: Map<string, number[]>;
};

function misses(): Map<string, number[]> {
  store.__deckviewPasswordMisses ??= new Map();
  return store.__deckviewPasswordMisses;
}

export function recordPasswordMiss(
  ip: string,
  linkId: string,
  now = Date.now(),
): void {
  const map = misses();
  const key = keyOf(ip, linkId);
  if (!map.has(key) && map.size >= MAX_TRACKED_KEYS) prune(now);
  // Re-insert so the Map's order stays oldest-first for prune().
  const times = [...recent(key, now), now].slice(-PASSWORD_MISS_LIMIT);
  map.delete(key);
  map.set(key, times);
}

export function isPasswordLimited(
  ip: string,
  linkId: string,
  now = Date.now(),
): boolean {
  return recent(keyOf(ip, linkId), now).length >= PASSWORD_MISS_LIMIT;
}

export function resetPasswordMisses(): void {
  misses().clear();
}

const keyOf = (ip: string, linkId: string) => `${ip} ${linkId}`;

function recent(key: string, now: number): number[] {
  const times = misses().get(key) ?? [];
  return times.filter((t) => now - t <= PASSWORD_MISS_WINDOW_MS);
}

// Drops stale keys first; if every key is recent, drops the oldest ones.
function prune(now: number): void {
  const map = misses();
  for (const key of map.keys()) {
    if (recent(key, now).length === 0) map.delete(key);
  }
  for (const key of map.keys()) {
    if (map.size < MAX_TRACKED_KEYS) return;
    map.delete(key);
  }
}
