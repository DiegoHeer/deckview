import { describe, expect, it } from "vitest";
import { holdEnd, holdProgress } from "./hold";

describe("holdProgress", () => {
  it("shows nothing for a short press", () => {
    expect(holdProgress(0)).toBeNull();
    expect(holdProgress(299)).toBeNull();
  });

  it("fills from 300 ms to 1.5 s", () => {
    expect(holdProgress(300)).toBe(0);
    expect(holdProgress(900)).toBe(0.5);
    expect(holdProgress(1500)).toBe(1);
    expect(holdProgress(5000)).toBe(1);
  });
});

describe("holdEnd", () => {
  it("tells a tap from a jump and a cancel", () => {
    expect(holdEnd("up", false)).toBe("tap");
    expect(holdEnd("up", true)).toBe("jump");
    expect(holdEnd("cancel", false)).toBe("cancel");
    expect(holdEnd("cancel", true)).toBe("jump");
  });
});
