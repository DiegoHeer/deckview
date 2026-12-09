import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  checkPictures,
  checkPicturesSize,
  picturesLabel,
  splitPictures,
  zipPictures,
} from "./picture-batch";

const MB = 1_048_576;

describe("splitPictures", () => {
  it("takes the pictures out, in any case", () => {
    const files = [{ name: "a.png" }, { name: "b.pptx" }, { name: "c.JPG" }];
    expect(splitPictures(files)).toEqual({
      pictures: [{ name: "a.png" }, { name: "c.JPG" }],
      others: [{ name: "b.pptx" }],
    });
  });
});

describe("checkPictures", () => {
  it("checks the size of all pictures together", () => {
    expect(checkPictures([{ size: 13 * MB }, { size: 13 * MB }])).toBe(
      "These 2 pictures are 26 MB together. The limit is 25 MB.",
    );
    expect(checkPictures([{ size: MB }, { size: MB }])).toBeNull();
  });

  it("refuses more pictures than a zip may hold", () => {
    const files = Array.from({ length: 2001 }, () => ({ size: 1 }));
    expect(checkPictures(files)).toBe(
      "These 2001 pictures are too many for one deck. The limit is 2,000.",
    );
  });

  it("checks the zip size with the pictures message", () => {
    expect(checkPicturesSize(3, 25 * MB + 1)).toBe(
      "These 3 pictures are 26 MB together. The limit is 25 MB.",
    );
    expect(checkPicturesSize(3, 25 * MB)).toBeNull();
  });
});

describe("zipPictures", () => {
  it("sorts the pictures and keeps two with the same name", () => {
    const file = (name: string, text: string) => ({
      name,
      bytes: new TextEncoder().encode(text),
    });
    const zip = zipPictures([
      file("slide-10.png", "ten"),
      file("slide-2.png", "two"),
      file("slide-2.png", "other two"),
    ]);
    expect(zip.name).toBe("slide.zip");
    const entries = unzipSync(zip.bytes);
    expect(Object.keys(entries)).toEqual([
      "slide-2.png",
      "slide-2 (2).png",
      "slide-10.png",
    ]);
    expect(new TextDecoder().decode(entries["slide-10.png"])).toBe("ten");
  });
});

describe("picturesLabel", () => {
  it("counts the pictures", () => {
    expect(picturesLabel(1)).toBe("1 picture");
    expect(picturesLabel(12)).toBe("12 pictures");
  });
});
