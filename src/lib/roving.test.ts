import { describe, expect, it } from "vitest";
import { nextIndex } from "./roving";

describe("nextIndex", () => {
  it("moves forward with ArrowRight and ArrowDown", () => {
    expect(nextIndex(0, 3, "ArrowRight")).toBe(1);
    expect(nextIndex(1, 3, "ArrowDown")).toBe(2);
  });

  it("moves back with ArrowLeft and ArrowUp", () => {
    expect(nextIndex(2, 3, "ArrowLeft")).toBe(1);
    expect(nextIndex(1, 3, "ArrowUp")).toBe(0);
  });

  it("wraps at both ends", () => {
    expect(nextIndex(2, 3, "ArrowRight")).toBe(0);
    expect(nextIndex(0, 3, "ArrowUp")).toBe(2);
  });

  it("goes to the first with Home and the last with End", () => {
    expect(nextIndex(1, 3, "Home")).toBe(0);
    expect(nextIndex(1, 3, "End")).toBe(2);
  });

  it("starts from the edge when nothing has focus yet", () => {
    expect(nextIndex(-1, 3, "ArrowDown")).toBe(0);
    expect(nextIndex(-1, 3, "ArrowUp")).toBe(2);
  });

  it("ignores other keys and empty lists", () => {
    expect(nextIndex(0, 3, "a")).toBeNull();
    expect(nextIndex(0, 3, "Enter")).toBeNull();
    expect(nextIndex(0, 0, "ArrowDown")).toBeNull();
  });
});
