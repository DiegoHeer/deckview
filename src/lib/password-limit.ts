// Wrong link passwords are limited per IP and per link, so nobody can guess
// a password by trying many. In memory: DeckView runs as one container.

export const PASSWORD_MISS_LIMIT = 10;
export const PASSWORD_MISS_WINDOW_MS = 3_600_000;
const MAX_TRACKED_KEYS = 10_000;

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
  map.set(key, [...recent(key, now), now]);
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

function prune(now: number): void {
  for (const key of misses().keys()) {
    if (recent(key, now).length === 0) misses().delete(key);
  }
}
