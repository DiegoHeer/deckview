import { describe, expect, it } from "vitest";
import { isCaptureReply, isDeckMessage } from "./protocol";

describe("isDeckMessage", () => {
  it("accepts every deck message", () => {
    for (const message of [
      { type: "dv:slide", key: "#2" },
      { type: "dv:slide", key: "", index: 0, count: 12 },
      { type: "dv:slide", key: "#2", notes: "Hi" },
      { type: "dv:key", key: "f" },
      { type: "dv:key", key: "Escape" },
      { type: "dv:key", key: "r" },
      { type: "dv:key", key: "c" },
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
      { type: "dv:slide", key: "#1", notes: 5 },
      { type: "dv:slide", key: "#1", notes: "x".repeat(5001) },
      { type: "dv:key", key: "a" },
      { type: "dv:nav", dir: "next" },
      { type: "dv:capture", blob: new Blob(["x"]) },
      { type: "dv:capture-failed" },
      { type: "x" },
      null,
      "dv:tap",
    ]) {
      expect(isDeckMessage(message)).toBe(false);
    }
  });
});

describe("isCaptureReply", () => {
  it("accepts a picture or a failure", () => {
    expect(isCaptureReply({ type: "dv:capture", blob: new Blob(["x"]) })).toBe(
      true,
    );
    expect(isCaptureReply({ type: "dv:capture-failed" })).toBe(true);
  });

  it("rejects anything else", () => {
    for (const message of [
      { type: "dv:capture" },
      { type: "dv:capture", blob: "x" },
      { type: "dv:tap" },
      null,
      "dv:capture-failed",
    ]) {
      expect(isCaptureReply(message)).toBe(false);
    }
  });
});
