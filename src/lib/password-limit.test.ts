import { beforeEach, describe, expect, it } from "vitest";
import {
  isPasswordLimited,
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

  it("counts each IP and each link on its own", () => {
    miss("1.2.3.4", "l1", PASSWORD_MISS_LIMIT);
    expect(isPasswordLimited("5.6.7.8", "l1", NOW)).toBe(false);
    expect(isPasswordLimited("1.2.3.4", "l2", NOW)).toBe(false);
  });
});
