import { beforeEach, describe, expect, it } from "vitest";
import {
  isPasswordLimited,
  MAX_TRACKED_KEYS,
  PASSWORD_MISS_LIMIT,
  PASSWORD_MISS_WINDOW_MS,
  recordPasswordMiss,
  resetPasswordMisses,
} from "./password-limit";

const NOW = 1_000_000_000;

function miss(ip: string, linkId: string, times: number) {
  for (let i = 0; i < times; i++) recordPasswordMiss(ip, linkId, NOW);
}

beforeEach(() => resetPasswordMisses());

describe("wrong password limit", () => {
  it("allows 9 wrong tries and blocks after the 10th", () => {
    miss("1.2.3.4", "l1", PASSWORD_MISS_LIMIT - 1);
    expect(isPasswordLimited("1.2.3.4", "l1", NOW)).toBe(false);
    miss("1.2.3.4", "l1", 1);
    expect(isPasswordLimited("1.2.3.4", "l1", NOW)).toBe(true);
  });

  it("forgets tries older than an hour", () => {
    miss("1.2.3.4", "l1", PASSWORD_MISS_LIMIT);
    const later = NOW + PASSWORD_MISS_WINDOW_MS + 1;
    expect(isPasswordLimited("1.2.3.4", "l1", later)).toBe(false);
  });

  it("never tracks more than the key cap, dropping the oldest", () => {
    for (let i = 0; i <= MAX_TRACKED_KEYS; i++) {
      recordPasswordMiss(`ip-${i}`, "l1", NOW);
    }
    const store = (
      globalThis as { __deckviewPasswordMisses?: Map<string, number[]> }
    ).__deckviewPasswordMisses;
    expect(store?.size).toBe(MAX_TRACKED_KEYS);
    expect(store?.has("ip-0 l1")).toBe(false);
    expect(store?.has(`ip-${MAX_TRACKED_KEYS} l1`)).toBe(true);
  });

  it("keeps at most the limit of tries per key", () => {
    miss("1.2.3.4", "l1", PASSWORD_MISS_LIMIT * 3);
    const store = (
      globalThis as { __deckviewPasswordMisses?: Map<string, number[]> }
    ).__deckviewPasswordMisses;
    expect(store?.get("1.2.3.4 l1")).toHaveLength(PASSWORD_MISS_LIMIT);
    expect(isPasswordLimited("1.2.3.4", "l1", NOW)).toBe(true);
  });

  it("counts each IP and each link on its own", () => {
    miss("1.2.3.4", "l1", PASSWORD_MISS_LIMIT);
    expect(isPasswordLimited("5.6.7.8", "l1", NOW)).toBe(false);
    expect(isPasswordLimited("1.2.3.4", "l2", NOW)).toBe(false);
  });
});
