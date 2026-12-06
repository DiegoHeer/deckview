import { describe, expect, it } from "vitest";
import { canAddVersion, kindFromName, titleFromName } from "./file-kind";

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

describe("titleFromName", () => {
  it("drops the extension", () => {
    expect(titleFromName("KVE pitch.html")).toBe("KVE pitch");
  });

  it("falls back for an empty name", () => {
    expect(titleFromName(".html")).toBe("Untitled deck");
  });

  it("trims", () => {
    expect(titleFromName("  x  .zip")).toBe("x");
  });

  it("cuts long names to 120 characters", () => {
    expect(titleFromName(`${"a".repeat(300)}.html`)).toHaveLength(120);
  });

  it("does not cut an emoji in half", () => {
    const title = titleFromName(`${"a".repeat(119)}😀b.html`);
    expect(title).toBe("a".repeat(119));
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
