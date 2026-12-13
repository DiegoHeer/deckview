import { describe, expect, it } from "vitest";
import { parseTheme } from "./theme";

describe("parseTheme", () => {
  it("keeps a known theme", () => {
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("system")).toBe("system");
  });

  it("falls back to system for a missing or unknown value", () => {
    expect(parseTheme(undefined)).toBe("system");
    expect(parseTheme("blue")).toBe("system");
  });
});
