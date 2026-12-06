import { describe, expect, it } from "vitest";
import { touchAction } from "./pdf-nav";

const at = (x: number, y = 100) => ({ x, y });

describe("touchAction", () => {
  it("turns a sideways swipe into a slide move", () => {
    expect(touchAction(at(200), at(140), 400)).toBe("next");
    expect(touchAction(at(200), at(260), 400)).toBe("prev");
  });

  it("ignores a vertical swipe", () => {
    expect(touchAction(at(200, 100), at(200, 160), 400)).toBeNull();
  });

  it("turns a tap on the sides into a move and the middle into a tap", () => {
    expect(touchAction(at(10), at(10), 400)).toBe("prev");
    expect(touchAction(at(390), at(390), 400)).toBe("next");
    expect(touchAction(at(200), at(200), 400)).toBe("tap");
  });

  it("ignores a short drag", () => {
    expect(touchAction(at(200), at(215), 400)).toBeNull();
  });
});
