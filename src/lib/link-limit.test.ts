import { beforeEach, describe, expect, it } from "vitest";
import {
  clientIp,
  isLinkLimited,
  LINK_MISS_WINDOW_MS,
  recordLinkMiss,
  resetLinkMisses,
} from "./link-limit";

const NOW = 1_000_000_000;

function miss(ip: string, times: number, now = NOW) {
  for (let i = 0; i < times; i++) recordLinkMiss(ip, now);
}

beforeEach(() => resetLinkMisses());

describe("link miss limit", () => {
  it("allows 20 unknown names per hour", () => {
    miss("1.2.3.4", 20);
    expect(isLinkLimited("1.2.3.4", NOW)).toBe(false);
  });

  it("blocks after the 21st", () => {
    miss("1.2.3.4", 21);
    expect(isLinkLimited("1.2.3.4", NOW)).toBe(true);
  });

  it("forgets misses older than an hour", () => {
    miss("1.2.3.4", 21);
    expect(isLinkLimited("1.2.3.4", NOW + LINK_MISS_WINDOW_MS + 1)).toBe(false);
  });

  it("counts each IP on its own", () => {
    miss("1.2.3.4", 21);
    expect(isLinkLimited("5.6.7.8", NOW)).toBe(false);
  });
});

describe("clientIp", () => {
  it("takes the last forwarded address, which the client cannot fake", () => {
    const headers = new Headers({ "x-forwarded-for": "6.6.6.6, 1.2.3.4" });
    expect(clientIp(headers)).toBe("1.2.3.4");
  });

  it("falls back to x-real-ip, then local", () => {
    expect(clientIp(new Headers({ "x-real-ip": "9.9.9.9" }))).toBe("9.9.9.9");
    expect(clientIp(new Headers())).toBe("local");
  });
});
