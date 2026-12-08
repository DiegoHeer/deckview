import { describe, expect, it } from "vitest";
import {
  ACCEPT,
  canAddVersion,
  isOldPowerPoint,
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
    expect(kindFromName("a.PDF")).toBe("pdf");
  });

  it("rejects everything else", () => {
    expect(kindFromName("a.ppt")).toBeNull();
    expect(kindFromName("a.txt")).toBeNull();
    expect(kindFromName("html")).toBeNull();
    expect(kindFromName("a.html.exe")).toBeNull();
  });
});

describe("isOldPowerPoint", () => {
  it("knows the .ppt ending, in any case", () => {
    expect(isOldPowerPoint("Deck.PPT")).toBe(true);
    expect(isOldPowerPoint("a.pptx")).toBe(false);
    expect(isOldPowerPoint("ppt")).toBe(false);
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

  it("puts pdf with pptx", () => {
    expect(canAddVersion("pptx", "pdf")).toBe(true);
    expect(canAddVersion("pdf", "pptx")).toBe(true);
    expect(canAddVersion("html", "pdf")).toBe(false);
  });
});

describe("typesText", () => {
  it("names the types for copy", () => {
    expect(typesText()).toBe(".html, .zip, .pptx or .pdf");
    expect(typesText(sameGroup("zip"))).toBe(".html or .zip");
    expect(typesText(sameGroup("pdf"))).toBe(".pptx or .pdf");
    expect(ACCEPT).toBe(".html,.htm,.zip,.pptx,.pdf");
  });
});
