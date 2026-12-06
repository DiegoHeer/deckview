import { describe, expect, it } from "vitest";
import { isDeckMessage } from "./protocol";

describe("isDeckMessage", () => {
  it("accepts every deck message", () => {
    for (const message of [
      { type: "dv:slide", key: "#2" },
      { type: "dv:slide", key: "", index: 0, count: 12 },
      { type: "dv:key", key: "f" },
      { type: "dv:key", key: "Escape" },
      { type: "dv:move" },
      { type: "dv:tap" },
    ]) {
      expect(isDeckMessage(message)).toBe(true);
    }
  });

  it("rejects anything else", () => {
    for (const message of [
      { type: "dv:slide" },
      { type: "dv:slide", key: "#1", count: -1 },
      { type: "dv:slide", key: "#1", index: 1.5 },
      { type: "dv:key", key: "a" },
      { type: "dv:nav", dir: "next" },
      { type: "x" },
      null,
      "dv:tap",
    ]) {
      expect(isDeckMessage(message)).toBe(false);
    }
  });
});
