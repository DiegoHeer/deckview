import { describe, expect, it } from "vitest";
import { canJump, formatElapsed, slideLabel } from "./remote-view";

describe("slideLabel", () => {
  it("shows the number and the total", () => {
    expect(slideLabel({ index: 3, count: 12 })).toEqual({
      number: "4",
      total: "/ 12",
      progress: 4 / 12,
    });
  });

  it("never fills the bar past the end", () => {
    expect(slideLabel({ index: 12, count: 12 })?.progress).toBe(1);
  });

  it("shows only the number when the total is unknown", () => {
    expect(slideLabel({ index: 3 })).toEqual({
      number: "Slide 4",
      total: null,
      progress: null,
    });
    expect(slideLabel({ index: 0, count: 0 })).toEqual({
      number: "Slide 1",
      total: null,
      progress: null,
    });
  });

  it("shows nothing when the slide is unknown", () => {
    expect(slideLabel({})).toBeNull();
    expect(slideLabel(null)).toBeNull();
  });
});

describe("formatElapsed", () => {
  it("counts minutes and seconds", () => {
    expect(formatElapsed(0)).toBe("0:00");
    expect(formatElapsed(65_000)).toBe("1:05");
  });

  it("adds hours after an hour", () => {
    expect(formatElapsed(3_725_000)).toBe("1:02:05");
  });

  it("never goes below zero", () => {
    expect(formatElapsed(-5)).toBe("0:00");
  });
});

describe("canJump", () => {
  it("is off only at the known end", () => {
    expect(canJump({ index: 0, count: 3 }, "prev")).toBe(false);
    expect(canJump({ index: 0, count: 3 }, "next")).toBe(true);
    expect(canJump({ index: 2, count: 3 }, "next")).toBe(false);
    expect(canJump({ index: 2 }, "next")).toBe(true);
    expect(canJump(null, "prev")).toBe(true);
  });
});
