import { afterEach, describe, expect, it, vi } from "vitest";
import { dataDir, deckVersionDir, stagingDir } from "./data-dir";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("dataDir", () => {
  it("defaults to /data", () => {
    vi.stubEnv("DATA_DIR", "");
    expect(dataDir()).toBe("/data");
  });

  it("uses DATA_DIR", () => {
    vi.stubEnv("DATA_DIR", "/tmp/x");
    expect(dataDir()).toBe("/tmp/x");
  });
});

describe("stagingDir", () => {
  it("is tmp inside the data dir", () => {
    vi.stubEnv("DATA_DIR", "/tmp/x");
    expect(stagingDir()).toBe("/tmp/x/tmp");
  });
});

describe("deckVersionDir", () => {
  it("is relative to the data dir", () => {
    expect(deckVersionDir("abc", 3)).toBe("decks/abc/v3");
  });
});
