import { describe, expect, it } from "vitest";
import {
  draftAt,
  escapeStep,
  hasTypedText,
  isControlClick,
  moveDraft,
  toggleStep,
} from "./ui-rules";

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

const pin = { x: 0.2, y: 0.4, w: null, h: null };
const area = { x: 0.1, y: 0.3, w: 0.25, h: 0.2 };
const draft = { ...pin, slideKey: "3", slideIndex: 3, body: "" };

describe("hasTypedText", () => {
  it("is true only for a draft with non-blank text", () => {
    expect(hasTypedText({ ...draft, body: "Hi" })).toBe(true);
    expect(hasTypedText({ ...draft, body: "  \n" })).toBe(false);
    expect(hasTypedText(draft)).toBe(false);
    expect(hasTypedText(null)).toBe(false);
  });
});

describe("draftAt", () => {
  it("starts the draft empty on the slide, with its key and index", () => {
    expect(draftAt({ key: "3", index: 3 }, pin)).toEqual(draft);
  });

  it("copies the size of an area", () => {
    expect(draftAt({ key: "3", index: 3 }, area)).toMatchObject(area);
  });

  it("has no slide index for a deck that reports none", () => {
    expect(draftAt({ key: "whole" }, pin).slideIndex).toBeNull();
  });
});

describe("moveDraft", () => {
  it("keeps the typed text and takes the new mark and slide", () => {
    const typed = { ...draft, body: "half typed" };
    expect(moveDraft(typed, { key: "4", index: 4 }, area)).toEqual({
      ...area,
      slideKey: "4",
      slideIndex: 4,
      body: "half typed",
    });
  });
});

describe("escapeStep", () => {
  it("cancels a draft before closing the panel", () => {
    expect(escapeStep({ showing: true, draft })).toBe("cancel");
  });

  it("closes the panel when nothing is pending", () => {
    expect(escapeStep({ showing: true, draft: null })).toBe("close");
  });

  it("passes Esc on when the panel is not on screen", () => {
    expect(escapeStep({ showing: false, draft })).toBe("pass");
  });
});

describe("toggleStep", () => {
  it("opens a closed panel", () => {
    expect(toggleStep({ open: false, draft: null })).toBe("open");
  });

  it("closes an open panel when nothing is typed", () => {
    expect(toggleStep({ open: true, draft: null })).toBe("close");
    expect(toggleStep({ open: true, draft })).toBe("close");
    expect(toggleStep({ open: true, draft: { ...draft, body: " " } })).toBe(
      "close",
    );
  });

  it("goes back to a draft with typed text instead of closing", () => {
    expect(toggleStep({ open: true, draft: { ...draft, body: "Hi" } })).toBe(
      "focus-draft",
    );
  });
});
