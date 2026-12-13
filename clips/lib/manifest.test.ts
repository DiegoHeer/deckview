import { describe, expect, it } from "vitest";
import { keepSegments, linkText } from "./manifest";

describe("linkText", () => {
  it("drops the scheme, whatever the link's name", () => {
    expect(linkText("https://decks.example.com/s/amber-wolf")).toBe(
      "decks.example.com/s/amber-wolf",
    );
    expect(linkText("https://decks.example.com/s/quiet-river-heron")).toBe(
      "decks.example.com/s/quiet-river-heron",
    );
  });
});

describe("keepSegments", () => {
  it("keeps what is around a wait", () => {
    expect(keepSegments(12, [[3, 6.5]])).toEqual([
      [0, 3],
      [6.5, 12],
    ]);
  });

  it("keeps short waits", () => {
    expect(keepSegments(12, [[3, 3.4]])).toEqual([[0, 12]]);
  });

  it("cuts several waits", () => {
    expect(
      keepSegments(12, [
        [2, 4],
        [7, 9],
      ]),
    ).toEqual([
      [0, 2],
      [4, 7],
      [9, 12],
    ]);
  });
});
