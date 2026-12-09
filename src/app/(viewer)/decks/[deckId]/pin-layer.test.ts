import { describe, expect, it } from "vitest";
import { isPinTouch, pinClass, spotFromClick } from "./pin-layer";

describe("isPinTouch", () => {
  const inside = (selectors: string[]) =>
    ({
      closest: (selector: string) =>
        selectors.some((s) => selector.split(", ").includes(s)) ? {} : null,
    }) as unknown as EventTarget;

  it("claims touches on a pin or in place mode", () => {
    expect(isPinTouch(inside([".pin"]))).toBe(true);
    expect(isPinTouch(inside([".pins.placing"]))).toBe(true);
  });

  it("leaves the slide area and non-elements to the stage", () => {
    expect(isPinTouch(inside([]))).toBe(false);
    expect(isPinTouch(null)).toBe(false);
  });
});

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

describe("pinClass", () => {
  const thread = { id: "t1", guest: false, resolved: false, y: 0.5 };

  it("hangs a pin near the top edge below its spot", () => {
    expect(pinClass({ ...thread, y: 0 }, null)).toBe("pin low");
    expect(pinClass({ ...thread, y: 0.19 }, null)).toBe("pin low");
    expect(pinClass({ ...thread, y: 0.2 }, null)).toBe("pin");
  });

  it("marks guest, resolved and active pins", () => {
    expect(pinClass({ ...thread, guest: true, resolved: true }, "t1")).toBe(
      "pin guest resolved on",
    );
  });
});
