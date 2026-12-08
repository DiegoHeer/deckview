import { afterEach, describe, expect, it, vi } from "vitest";
import { withoutCanvasWarnings } from "./quiet-pdfjs";

const CANVAS_WARNINGS = [
  'Warning: Cannot load "@napi-rs/canvas" package: "Error: Cannot find module \'@napi-rs/canvas\'".',
  "Warning: Cannot polyfill `DOMMatrix`, rendering may be broken.",
  "Warning: Cannot polyfill `Path2D`, rendering may be broken.",
];

afterEach(() => {
  vi.restoreAllMocks();
});

describe("withoutCanvasWarnings", () => {
  it("drops the 3 canvas warnings and keeps others", async () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const result = await withoutCanvasWarnings(async () => {
      for (const line of CANVAS_WARNINGS) console.warn(line);
      console.warn("Warning: something else");
      return 7;
    });
    expect(result).toBe(7);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith("Warning: something else");
  });

  it("restores console.warn after a load", async () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    await withoutCanvasWarnings(async () => 1);
    expect(console.warn).toBe(spy);
  });

  it("restores console.warn when the load fails", async () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(
      withoutCanvasWarnings(async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(console.warn).toBe(spy);
  });
});
