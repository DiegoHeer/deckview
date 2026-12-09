import { describe, expect, it } from "vitest";
import { areaStyle, bigAreasFirst, isPinTouch, pinClass } from "./pin-layer";

describe("isPinTouch", () => {
  const inside = (selectors: string[]) =>
    ({
      closest: (selector: string) =>
        selectors.some((s) => selector.split(", ").includes(s)) ? {} : null,
    }) as unknown as EventTarget;

  it("claims touches on a pin, an area or in place mode", () => {
    expect(isPinTouch(inside([".pin"]))).toBe(true);
    expect(isPinTouch(inside([".carea"]))).toBe(true);
    expect(isPinTouch(inside([".pins.placing"]))).toBe(true);
  });

  it("leaves the slide area and non-elements to the stage", () => {
    expect(isPinTouch(inside([]))).toBe(false);
    expect(isPinTouch(null)).toBe(false);
  });
});

describe("areaStyle", () => {
  it("places the box in percent of the slide", () => {
    expect(areaStyle({ x: 0.1, y: 0.25, w: 0.5, h: 0.125 })).toEqual({
      left: "10%",
      top: "25%",
      width: "50%",
      height: "12.5%",
    });
  });
});

describe("pinClass", () => {
  const thread = { id: "t1", guest: false, resolved: false, y: 0.5 };

  it("hangs a pin near the top edge below its spot", () => {
    expect(pinClass({ ...thread, y: 0 }, null)).toBe("pin low");
    expect(pinClass({ ...thread, y: 0.19 }, null)).toBe("pin low");
    expect(pinClass({ ...thread, y: 0.2 }, null)).toBe("pin");
  });

  it("hangs the marker of an area near the top edge below its corner", () => {
    const area = { ...thread, y: 0.1, w: 0.3, h: 0.2 };
    expect(pinClass(area, null)).toBe("pin low");
  });

  it("marks guest, resolved and active pins", () => {
    expect(pinClass({ ...thread, guest: true, resolved: true }, "t1")).toBe(
      "pin guest resolved on",
    );
  });
});

describe("bigAreasFirst", () => {
  const pin = { x: 0.5, y: 0.5, w: null, h: null };
  const big = { x: 0, y: 0, w: 0.8, h: 0.8 };
  const small = { x: 0.4, y: 0.4, w: 0.2, h: 0.2 };

  it("draws big areas under small ones and pins on top", () => {
    expect(bigAreasFirst([pin, small, big])).toEqual([big, small, pin]);
  });

  it("keeps the order of equal sizes", () => {
    const other = { ...pin, x: 0.1 };
    expect(bigAreasFirst([pin, other])).toEqual([pin, other]);
  });
});
