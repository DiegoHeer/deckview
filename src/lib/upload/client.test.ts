import { describe, expect, it } from "vitest";
import { checkFile } from "./client";

describe("checkFile", () => {
  it("refuses other file types", () => {
    expect(checkFile({ name: "a.txt", size: 1 })).toBe(
      "Only .html, .zip, .pptx or .pdf files",
    );
  });

  it("asks for a .pptx instead of a .ppt", () => {
    expect(checkFile({ name: "deck.ppt", size: 10 })).toBe(
      "Old .ppt files are not supported. Open it in PowerPoint and save it as .pptx.",
    );
  });

  it("names a file over the limit and its size", () => {
    expect(checkFile({ name: "Big.pptx", size: 63_963_136 })).toBe(
      "Big.pptx is 61 MB. The limit is 25 MB.",
    );
  });

  it("never says the size equals the limit", () => {
    expect(checkFile({ name: "a.html", size: 26_214_401 })).toBe(
      "a.html is 26 MB. The limit is 25 MB.",
    );
  });

  it("accepts a file of exactly 25 MB", () => {
    expect(checkFile({ name: "ok.zip", size: 26_214_400 })).toBeNull();
  });
});
