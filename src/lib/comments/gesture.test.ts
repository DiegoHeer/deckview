import { describe, expect, it } from "vitest";
import { spotFromGesture } from "./gesture";

const rect = { left: 0, top: 0, width: 1000, height: 500 };
const at = (clientX: number, clientY: number) => ({ clientX, clientY });

describe("spotFromGesture", () => {
  it("turns a short move into a pin at the start point", () => {
    expect(spotFromGesture(rect, at(100, 50), at(103, 50))).toEqual({
      x: 0.1,
      y: 0.1,
      w: null,
      h: null,
    });
  });

  it("turns a drag into an area from its top-left corner", () => {
    expect(spotFromGesture(rect, at(100, 50), at(300, 150))).toEqual({
      x: 0.1,
      y: 0.1,
      w: 0.2,
      h: 0.2,
    });
  });

  it("gives the same area when dragged backwards", () => {
    expect(spotFromGesture(rect, at(300, 150), at(100, 50))).toEqual(
      spotFromGesture(rect, at(100, 50), at(300, 150)),
    );
  });

  it("clamps an area that ends past the slide edge", () => {
    const spot = spotFromGesture(rect, at(800, 50), at(1200, 150));
    expect(spot.x + (spot.w ?? 0)).toBe(1);
    expect(spot.w).toBe(0.2);
  });

  it("keeps at most 4 decimals", () => {
    const spot = spotFromGesture(rect, at(100.123456, 50), at(399.98765, 250));
    for (const n of [spot.x, spot.y, spot.w, spot.h]) {
      expect(Math.round((n ?? 0) * 1e4) / 1e4).toBe(n);
    }
  });

  it("offsets by the box position", () => {
    const moved = { left: 100, top: 20, width: 1000, height: 500 };
    expect(spotFromGesture(moved, at(200, 70), at(203, 70))).toEqual({
      x: 0.1,
      y: 0.1,
      w: null,
      h: null,
    });
  });

  it("turns a straight drag along one axis into a pin", () => {
    expect(spotFromGesture(rect, at(100, 50), at(100, 300))).toEqual({
      x: 0.1,
      y: 0.1,
      w: null,
      h: null,
    });
  });

  it("makes 5 px a pin and 6 px an area", () => {
    expect(spotFromGesture(rect, at(100, 50), at(103, 54)).w).toBeNull();
    expect(
      spotFromGesture(rect, at(100, 50), at(104.5, 54.5)).w,
    ).not.toBeNull();
  });

  it("gives a pin at 0, 0 for a box with no size", () => {
    const flat = { left: 0, top: 0, width: 0, height: 0 };
    expect(spotFromGesture(flat, at(10, 10), at(90, 90))).toEqual({
      x: 0,
      y: 0,
      w: null,
      h: null,
    });
  });
});
