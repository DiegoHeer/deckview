const KEY = "dv:remote-hold-hint-seen";

// Storage can throw (Safari private mode) or be missing: the hint then shows.
export function holdHintSeen(storage?: Pick<Storage, "getItem">): boolean {
  try {
    return (storage ?? globalThis.localStorage).getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function markHoldHintSeen(storage?: Pick<Storage, "setItem">): void {
  try {
    (storage ?? globalThis.localStorage).setItem(KEY, "1");
  } catch {
    // Not remembered: the hint shows again next time.
  }
}
