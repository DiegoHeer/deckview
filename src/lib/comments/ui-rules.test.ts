import { describe, expect, it } from "vitest";
import { draftAt, escapeStep, isControlClick } from "./ui-rules";

describe("isControlClick", () => {
  const inside = (selector: string) =>
    ({
      closest: (s: string) => (s.includes(selector) ? {} : null),
    }) as unknown as EventTarget;

  it("is true for buttons, fields and menus", () => {
    for (const tag of ["button", "textarea", "input", "[role=menu]"]) {
      expect(isControlClick(inside(tag))).toBe(true);
    }
  });

  it("is false for plain card text and for no target", () => {
    expect(isControlClick(inside("none"))).toBe(false);
    expect(isControlClick(null)).toBe(false);
  });
});

const draft = { x: 0.2, y: 0.4, slideKey: "3", slideIndex: 3 };

describe("draftAt", () => {
  it("copies the slide key and index into the draft", () => {
    expect(draftAt({ key: "3", index: 3 }, { x: 0.2, y: 0.4 })).toEqual(draft);
  });

  it("has no slide index for a deck that reports none", () => {
    expect(draftAt({ key: "whole" }, { x: 0, y: 1 }).slideIndex).toBeNull();
  });
});

describe("escapeStep", () => {
  it("cancels the place mode first", () => {
    expect(escapeStep({ showing: true, placing: true, draft: null })).toBe(
      "cancel",
    );
  });

  it("cancels a draft before closing the panel", () => {
    expect(escapeStep({ showing: true, placing: false, draft })).toBe("cancel");
  });

  it("closes the panel when nothing is pending", () => {
    expect(escapeStep({ showing: true, placing: false, draft: null })).toBe(
      "close",
    );
  });

  it("passes Esc on when the panel is not on screen", () => {
    expect(escapeStep({ showing: false, placing: false, draft: null })).toBe(
      "pass",
    );
  });
});
