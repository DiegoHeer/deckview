import { describe, expect, it } from "vitest";
import { THUMB_WIDTH } from "./capture-pdf";
import { smallerSize } from "./encode";

describe("smallerSize", () => {
  it("shrinks both sides and keeps the aspect", () => {
    const size = smallerSize(640, 360);

    expect(size).toEqual({ width: 480, height: 270 });
  });

  it("keeps shrinking until it passes the minimum width", () => {
    let width = THUMB_WIDTH;
    let height = 360;
    let steps = 0;
    while (width >= 160) {
      ({ width, height } = smallerSize(width, height));
      steps++;
    }

    expect(steps).toBeLessThan(10);
    expect(width).toBeLessThan(160);
  });
});
