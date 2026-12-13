import { describe, expect, it } from "vitest";
import { overBudget } from "./budget";

describe("overBudget", () => {
  it("names a main clip over 3 MB", () => {
    expect(overBudget({ main: 3.1e6 })).toEqual([
      "main is 3.1 MB (limit 3 MB)",
    ]);
  });

  it("names a feature clip over 2 MB", () => {
    expect(overBudget({ share: 2.4e6 })).toEqual([
      "share is 2.4 MB (limit 2 MB)",
    ]);
  });

  it("passes clips within their limits", () => {
    expect(overBudget({ upload: 1.9e6, share: 1.9e6 })).toEqual([]);
  });

  it("names the total when all clips together are over 15 MB", () => {
    const names = ["a", "b", "c", "d", "e", "f", "g", "h"];
    const sizes = Object.fromEntries(names.map((n) => [n, 1.99e6]));
    expect(overBudget(sizes)).toEqual(["all clips are 15.9 MB (limit 15 MB)"]);
  });
});
