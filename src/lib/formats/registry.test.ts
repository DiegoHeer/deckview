import { describe, expect, it } from "vitest";
import {
  ACCEPT,
  canAddVersion,
  kindFromName,
  sameGroup,
  typesText,
} from "./registry";

describe("kindFromName", () => {
  it("knows the accepted extensions, in any case", () => {
    expect(kindFromName("a.HTML")).toBe("html");
    expect(kindFromName("a.htm")).toBe("html");
    expect(kindFromName("a.zip")).toBe("zip");
    expect(kindFromName("a.pptx")).toBe("pptx");
  });

  it("rejects everything else", () => {
    expect(kindFromName("a.pdf")).toBeNull();
    expect(kindFromName("html")).toBeNull();
    expect(kindFromName("a.html.exe")).toBeNull();
  });
});

describe("canAddVersion", () => {
  it("treats html and zip as one family", () => {
    expect(canAddVersion("html", "zip")).toBe(true);
    expect(canAddVersion("zip", "html")).toBe(true);
  });

  it("keeps pptx apart", () => {
    expect(canAddVersion("html", "pptx")).toBe(false);
    expect(canAddVersion("pptx", "zip")).toBe(false);
    expect(canAddVersion("pptx", "pptx")).toBe(true);
  });
});

describe("typesText", () => {
  it("names the types for copy", () => {
    expect(typesText()).toBe(".html, .zip or .pptx");
    expect(typesText(sameGroup("zip"))).toBe(".html or .zip");
    expect(typesText(sameGroup("pptx"))).toBe(".pptx");
    expect(ACCEPT).toBe(".html,.htm,.zip,.pptx");
  });
});
