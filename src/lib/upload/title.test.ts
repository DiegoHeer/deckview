import { describe, expect, it } from "vitest";
import { titleFromName } from "./title";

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
