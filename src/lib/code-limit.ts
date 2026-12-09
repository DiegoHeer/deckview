// Emailed codes are limited per IP, so one address cannot make the app mail
// codes to many people. In memory: DeckView runs as one container.

export const CODE_IP_LIMIT = 20;
export const CODE_IP_WINDOW_MS = 3_600_000;
export const MAX_TRACKED_IPS = 10_000;

// On globalThis so every module copy the bundler makes shares one store.
const store = globalThis as typeof globalThis & {
  __deckviewCodeSends?: Map<string, number[]>;
};

function sends(): Map<string, number[]> {
  store.__deckviewCodeSends ??= new Map();
  return store.__deckviewCodeSends;
}

export function recordCodeSend(ip: string, now = Date.now()): void {
  const map = sends();
  if (!map.has(ip) && map.size >= MAX_TRACKED_IPS) prune(now);
  // Re-insert so the Map's order stays oldest-first for prune().
  const times = [...recent(ip, now), now].slice(-CODE_IP_LIMIT);
  map.delete(ip);
  map.set(ip, times);
}

export function isCodeLimited(ip: string, now = Date.now()): boolean {
  return recent(ip, now).length >= CODE_IP_LIMIT;
}

export function resetCodeSends(): void {
  sends().clear();
}

function recent(ip: string, now: number): number[] {
  const times = sends().get(ip) ?? [];
  return times.filter((t) => now - t <= CODE_IP_WINDOW_MS);
}

// Drops stale keys first; if every key is recent, drops the oldest ones.
function prune(now: number): void {
  const map = sends();
  for (const ip of map.keys()) {
    if (recent(ip, now).length === 0) map.delete(ip);
  }
  for (const ip of map.keys()) {
    if (map.size < MAX_TRACKED_IPS) return;
    map.delete(ip);
  }
}
