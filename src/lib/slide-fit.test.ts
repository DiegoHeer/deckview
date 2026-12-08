import { describe, expect, it } from "vitest";
import { fitInto, pageRatio } from "./slide-fit";

describe("pageRatio", () => {
  it("gives the page shape as a CSS aspect-ratio value", () => {
    expect(pageRatio({ width: 800, height: 450 })).toBe("800 / 450");
  });
});

describe("fitInto", () => {
  it("fills the box height when the page is narrower than the box", () => {
    expect(
      fitInto({ width: 800, height: 600 }, { width: 1600, height: 900 }),
    ).toEqual({ width: 1200, height: 900 });
  });

  it("fits a portrait page into a wide box", () => {
    expect(
      fitInto({ width: 450, height: 800 }, { width: 1000, height: 400 }),
    ).toEqual({ width: 225, height: 400 });
  });

  it("fills the box width when the page is wider than the box", () => {
    expect(
      fitInto({ width: 1600, height: 900 }, { width: 800, height: 600 }),
    ).toEqual({ width: 800, height: 450 });
  });
});
