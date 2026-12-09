import { describe, expect, it } from "vitest";
import { spotFromClick } from "./pin-layer";

const rect = { left: 100, top: 50, width: 400, height: 200 };

describe("spotFromClick", () => {
  it("maps the centre to 0.5 / 0.5", () => {
    expect(spotFromClick(rect, 300, 150)).toEqual({ x: 0.5, y: 0.5 });
  });

  it("clamps clicks outside the box", () => {
    expect(spotFromClick(rect, 0, 1000)).toEqual({ x: 0, y: 1 });
    expect(spotFromClick(rect, 900, -10)).toEqual({ x: 1, y: 0 });
  });

  it("rounds to four decimals", () => {
    expect(spotFromClick(rect, 101, 51).x).toBe(0.0025);
    expect(spotFromClick({ ...rect, width: 3 }, 101, 150).x).toBe(0.3333);
  });
});
