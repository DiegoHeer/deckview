import { describe, expect, it } from "vitest";
import {
  byNaturalName,
  isPictureName,
  picturesTitle,
  pictureType,
} from "./pictures";

const bytes = (...values: (number | string)[]) =>
  new Uint8Array(
    values.flatMap((v) =>
      typeof v === "string" ? [...v].map((c) => c.charCodeAt(0)) : [v],
    ),
  );

describe("pictureType", () => {
  it("knows the four picture types by their first bytes", () => {
    expect(pictureType(bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe(
      "png",
    );
    expect(pictureType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("jpg");
    expect(pictureType(bytes("GIF89a", 0))).toBe("gif");
    expect(pictureType(bytes("GIF87a"))).toBe("gif");
    expect(pictureType(bytes("RIFF", 0, 0, 0, 0, "WEBPVP8 "))).toBe("webp");
  });

  it("refuses everything else", () => {
    expect(pictureType(bytes("<html>"))).toBeNull();
    expect(pictureType(new Uint8Array())).toBeNull();
    expect(pictureType(bytes("RIFF", 0, 0, 0, 0, "WAVEfmt "))).toBeNull();
  });
});

describe("isPictureName", () => {
  it("knows the picture endings, in any case", () => {
    expect(isPictureName("A.JPEG")).toBe(true);
    expect(isPictureName("x/b.webp")).toBe(true);
    expect(isPictureName("a.svg")).toBe(false);
    expect(isPictureName("png")).toBe(false);
  });
});

describe("byNaturalName", () => {
  it("sorts numbers by value and ignores case", () => {
    expect(
      ["Slide10.PNG", "slide2.png", "slide1.png"].sort(byNaturalName),
    ).toEqual(["slide1.png", "slide2.png", "Slide10.PNG"]);
  });
});

describe("picturesTitle", () => {
  it("names the deck after the first picture, without its number", () => {
    expect(picturesTitle(["x/slide-02.png", "x/slide-01.png"])).toBe("slide");
    expect(picturesTitle(["Q3 review 1.png"])).toBe("Q3 review");
  });

  it("falls back to Pictures", () => {
    expect(picturesTitle(["001.jpg"])).toBe("Pictures");
    expect(picturesTitle([])).toBe("Pictures");
  });
});
