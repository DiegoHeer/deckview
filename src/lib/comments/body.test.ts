import { describe, expect, it } from "vitest";
import { cleanBody, cleanSpot } from "./body";

describe("cleanBody", () => {
  it("trims the text", () => {
    expect(cleanBody("  hi  ")).toBe("hi");
  });

  it("rejects blank and non-string input", () => {
    expect(cleanBody("   ")).toBeNull();
    expect(cleanBody(42)).toBeNull();
  });

  it("allows 2000 characters and rejects 2001", () => {
    expect(cleanBody("a".repeat(2000))).toBe("a".repeat(2000));
    expect(cleanBody("a".repeat(2001))).toBeNull();
  });
});

describe("cleanSpot", () => {
  it("accepts values from 0 to 1", () => {
    expect(cleanSpot(0, 1)).toEqual({ x: 0, y: 1, w: null, h: null });
    expect(cleanSpot(0.5, 0.25)).toEqual({
      x: 0.5,
      y: 0.25,
      w: null,
      h: null,
    });
  });

  it("rejects out-of-range, non-number and NaN values", () => {
    expect(cleanSpot(-0.01, 0.5)).toBeNull();
    expect(cleanSpot(0.5, 1.01)).toBeNull();
    expect(cleanSpot("0.5", 0.5)).toBeNull();
    expect(cleanSpot(Number.NaN, 0)).toBeNull();
  });

  it("accepts an area that fits on the slide", () => {
    expect(cleanSpot(0.1, 0.1, 0.2, 0.2)).toEqual({
      x: 0.1,
      y: 0.1,
      w: 0.2,
      h: 0.2,
    });
  });

  it("rejects a half-given, overflowing, negative or empty area", () => {
    expect(cleanSpot(0.1, 0.1, 0.2)).toBeNull();
    expect(cleanSpot(0.1, 0.1, 0.2, null)).toBeNull();
    expect(cleanSpot(0.5, 0.1, 0.9, 0.2)).toBeNull();
    expect(cleanSpot(0.1, 0.1, 0.2, -0.1)).toBeNull();
    expect(cleanSpot(0.1, 0.1, 0, 0.2)).toBeNull();
  });
});
