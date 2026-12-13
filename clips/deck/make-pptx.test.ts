import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unzipSync } from "fflate";
import { afterAll, describe, expect, it } from "vitest";
import { makePptx } from "./make-pptx";

describe("the PowerPoint copy", () => {
  const dir = mkdtempSync(join(tmpdir(), "halftone-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("has 12 slides with real text", async () => {
    const file = join(dir, "halftone.pptx");
    await makePptx(file);
    const zip = unzipSync(readFileSync(file));
    const slides = Object.keys(zip).filter((n) =>
      /^ppt\/slides\/slide\d+\.xml$/.test(n),
    );
    expect(slides).toHaveLength(12);
    const first = new TextDecoder().decode(zip["ppt/slides/slide1.xml"]);
    expect(first).toContain("Northwind");
  });
});
