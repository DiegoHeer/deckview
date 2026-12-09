import { describe, expect, it } from "vitest";
import { viewerKeyAction } from "./viewer-keys";

describe("viewerKeyAction", () => {
  it("maps the viewer keys", () => {
    for (const key of ["ArrowRight", "PageDown", " "]) {
      expect(viewerKeyAction(key, "BODY")).toBe("next");
    }
    for (const key of ["ArrowLeft", "PageUp"]) {
      expect(viewerKeyAction(key, "BODY")).toBe("prev");
    }
    expect(viewerKeyAction("f", "BODY")).toBe("fullscreen");
    expect(viewerKeyAction("F", "BODY")).toBe("fullscreen");
    expect(viewerKeyAction("Escape", "BUTTON")).toBe("escape");
    expect(viewerKeyAction("r", "BODY")).toBe("remote");
    expect(viewerKeyAction("R", "BODY")).toBe("remote");
    expect(viewerKeyAction("c", "DIV")).toBe("comments");
    expect(viewerKeyAction("C", "DIV")).toBe("comments");
    expect(viewerKeyAction("Home", "BODY")).toBe("start");
    expect(viewerKeyAction("End", "BODY")).toBe("end");
  });

  it("leaves the arrow keys to a tab list but keeps the other keys", () => {
    for (const key of [
      "ArrowLeft",
      "ArrowRight",
      "PageDown",
      "PageUp",
      "Home",
      "End",
    ]) {
      expect(viewerKeyAction(key, "BUTTON", true)).toBeNull();
    }
    expect(viewerKeyAction("Escape", "BUTTON", true)).toBe("escape");
    expect(viewerKeyAction("c", "BUTTON", true)).toBe("comments");
  });

  it("ignores other keys and form fields", () => {
    expect(viewerKeyAction("a", "BODY")).toBeNull();
    for (const tag of ["INPUT", "TEXTAREA", "SELECT"]) {
      expect(viewerKeyAction("ArrowRight", tag)).toBeNull();
      expect(viewerKeyAction("f", tag)).toBeNull();
      expect(viewerKeyAction("r", tag)).toBeNull();
      expect(viewerKeyAction("c", tag)).toBeNull();
      expect(viewerKeyAction("Home", tag)).toBeNull();
    }
  });
});
