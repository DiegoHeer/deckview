import { describe, expect, it } from "vitest";
import { smallerSize, THUMB_WIDTH, thumbScale } from "./capture-pdf";
import { MAX_THUMB_HEIGHT } from "./image";

function outputSize(width: number, height: number) {
  const scale = thumbScale(width, height);
  return {
    width: Math.floor(width * scale),
    height: Math.floor(height * scale),
  };
}

describe("thumbScale", () => {
  it("fits a 16:9 page to the capture width", () => {
    expect(outputSize(960, 540)).toEqual({ width: 640, height: 360 });
  });

  it("limits a portrait A4 page by height", () => {
    const size = outputSize(595, 842);
    expect(size.height).toBeLessThanOrEqual(MAX_THUMB_HEIGHT);
    expect(size.width).toBeLessThan(THUMB_WIDTH);
  });

  it("fits a square page to the capture width", () => {
    expect(outputSize(1000, 1000)).toEqual({ width: 640, height: 640 });
  });

  it("keeps a page that is already 640 wide at scale 1", () => {
    expect(thumbScale(640, 360)).toBe(1);
  });
});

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
