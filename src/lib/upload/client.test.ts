import { describe, expect, it } from "vitest";
import { checkFile } from "./client";

describe("checkFile", () => {
  it("refuses other file types", () => {
    expect(checkFile({ name: "a.pdf", size: 1 })).toBe(
      "Only .html, .zip or .pptx files",
    );
  });

  it("names a file over the limit and its size", () => {
    expect(checkFile({ name: "Big.pptx", size: 63_963_136 })).toBe(
      "Big.pptx is 61 MB. The limit is 25 MB.",
    );
  });

  it("accepts a file of exactly 25 MB", () => {
    expect(checkFile({ name: "ok.zip", size: 26_214_400 })).toBeNull();
  });
});
