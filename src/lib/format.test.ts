import { describe, expect, it } from "vitest";
import { formatMb, formatWhen } from "./format";

// Local times, so the test does not depend on the machine's time zone.
const now = new Date(2026, 11, 6, 15, 30); // Sun 6 Dec 2026, 15:30

describe("formatWhen", () => {
  it.each([
    ["under a minute ago", new Date(2026, 11, 6, 15, 29, 30), "just now"],
    ["earlier today", new Date(2026, 11, 6, 14, 2), "today 14:02"],
    ["yesterday", new Date(2026, 11, 5, 23, 59), "yesterday"],
    ["two days ago", new Date(2026, 11, 4, 9, 0), "Fri"],
    ["six days ago", new Date(2026, 10, 30, 9, 0), "Mon"],
    ["a week ago", new Date(2026, 10, 29, 9, 0), "29 Nov"],
    ["this year", new Date(2026, 0, 3, 9, 0), "3 Jan"],
    ["an earlier year", new Date(2025, 11, 3, 9, 0), "3 Dec 2025"],
  ])("formats %s", (_label, date, expected) => {
    expect(formatWhen(date, now)).toBe(expected);
  });
});

describe("formatMb", () => {
  it("shows megabytes with one decimal", () => {
    expect(formatMb(8_493_465)).toBe("8.1");
    expect(formatMb(13_212_058)).toBe("12.6");
  });
});
