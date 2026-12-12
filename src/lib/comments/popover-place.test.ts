import { describe, expect, it } from "vitest";
import { markEdges, placeBox } from "./popover-place";

describe("markEdges", () => {
  // 800 × 450, 100 px from the left and 50 px from the top of the frame.
  const stage = { left: 100, top: 50, right: 900, bottom: 500 };

  it("draws a pin above its spot", () => {
    expect(markEdges({ x: 0.5, y: 0.5, w: null, h: null }, stage)).toEqual({
      left: 486,
      right: 514,
      top: 237,
      bottom: 275,
    });
  });

  it("hangs a pin near the top edge below its spot", () => {
    expect(markEdges({ x: 0.5, y: 0.1, w: null, h: null }, stage)).toEqual({
      left: 486,
      right: 514,
      top: 95,
      bottom: 133,
    });
  });

  it("uses an area's own box", () => {
    expect(markEdges({ x: 0.25, y: 0.2, w: 0.5, h: 0.4 }, stage)).toEqual({
      left: 300,
      right: 700,
      top: 140,
      bottom: 320,
    });
  });
});

describe("placeBox", () => {
  const frame = { width: 1000, height: 600 };
  const box = { width: 290, height: 170 };

  it("opens to the right when there is room", () => {
    const mark = { left: 300, right: 330, top: 200, bottom: 240 };
    expect(placeBox(mark, box, frame)).toMatchObject({
      side: "right",
      left: 342,
      top: 190,
    });
  });

  it("flips left near the right edge", () => {
    const mark = { left: 800, right: 830, top: 200, bottom: 240 };
    expect(placeBox(mark, box, frame)).toMatchObject({
      side: "left",
      left: 498,
    });
  });

  it("opens below when neither side has room", () => {
    const mark = { left: 200, right: 800, top: 100, bottom: 200 };
    expect(placeBox(mark, box, frame)).toMatchObject({
      side: "below",
      left: 200,
      top: 212,
    });
  });

  it("opens above when below has no room either", () => {
    const mark = { left: 200, right: 800, top: 300, bottom: 500 };
    expect(placeBox(mark, box, frame)).toMatchObject({
      side: "above",
      top: 118,
    });
  });

  it("keeps a box that fits nowhere inside the frame, on the roomier side", () => {
    const small = { width: 320, height: 240 };
    const mark = { left: 20, right: 300, top: 60, bottom: 160 };
    expect(placeBox(mark, box, small)).toMatchObject({
      side: "below",
      left: 20,
      top: 62,
    });
    const high = { left: 20, right: 300, top: 90, bottom: 200 };
    expect(placeBox(high, box, small)).toMatchObject({ side: "above", top: 8 });
  });

  it("keeps the box inside the frame near the bottom", () => {
    const mark = { left: 300, right: 330, top: 560, bottom: 598 };
    expect(placeBox(mark, box, frame).top).toBe(422);
  });

  it("pins a box taller than the frame to the top inset", () => {
    const mark = { left: 300, right: 330, top: 100, bottom: 138 };
    expect(placeBox(mark, box, { width: 1000, height: 120 }).top).toBe(8);
  });

  it("keeps the arrow on the box edge", () => {
    const mark = { left: 300, right: 330, top: 560, bottom: 598 };
    const { arrow } = placeBox(mark, box, frame);
    expect(arrow).toBeGreaterThanOrEqual(12);
    expect(arrow).toBeLessThanOrEqual(box.height - 12);
  });
});
