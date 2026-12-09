import { describe, expect, it } from "vitest";
import { pageIndex, slideEnds } from "./slide-ends";

describe("pageIndex", () => {
  it("moves one page or jumps to an end", () => {
    expect(pageIndex(3, 9, "next")).toBe(4);
    expect(pageIndex(3, 9, "prev")).toBe(2);
    expect(pageIndex(3, 9, "start")).toBe(0);
    expect(pageIndex(3, 9, "end")).toBe(8);
  });

  it("stays inside the deck", () => {
    expect(pageIndex(8, 9, "next")).toBe(8);
    expect(pageIndex(0, 9, "prev")).toBe(0);
    expect(pageIndex(0, 1, "end")).toBe(0);
  });
});

describe("slideEnds", () => {
  it("knows no end without an index", () => {
    const neither = { atFirst: false, atLast: false };
    expect(slideEnds(null)).toEqual(neither);
    expect(slideEnds({})).toEqual(neither);
  });

  it("finds the first and the last slide", () => {
    expect(slideEnds({ index: 0 })).toEqual({ atFirst: true, atLast: false });
    expect(slideEnds({ index: 4, count: 5 })).toEqual({
      atFirst: false,
      atLast: true,
    });
    expect(slideEnds({ index: 0, count: 1 })).toEqual({
      atFirst: true,
      atLast: true,
    });
  });
});
