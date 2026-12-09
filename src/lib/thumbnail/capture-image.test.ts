import { describe, expect, it } from "vitest";
import { thumbSize } from "./capture-image";
import { MAX_THUMB_HEIGHT } from "./image";

describe("thumbSize", () => {
  it("fits a 16:9 picture to the capture width", () => {
    expect(thumbSize(1920, 1080)).toEqual({ width: 640, height: 360 });
  });

  it("limits a portrait picture by height", () => {
    const size = thumbSize(1080, 1920);
    expect(size.height).toBeLessThanOrEqual(MAX_THUMB_HEIGHT);
    expect(size).toEqual({ width: 405, height: 720 });
  });

  it("keeps at least one pixel on each side", () => {
    expect(thumbSize(8000, 10)).toEqual({ width: 640, height: 1 });
  });
});
