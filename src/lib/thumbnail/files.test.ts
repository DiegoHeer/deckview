import {
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { findThumbnail, removeThumbnail, saveThumbnail } from "./files";

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return { ...actual, linkSync: vi.fn(actual.linkSync) };
});

const filePath = "decks/d1/v1/original.pptx";
let root: string;

beforeEach(async () => {
  const actual = await vi.importActual<typeof import("node:fs")>("node:fs");
  vi.mocked(linkSync).mockImplementation(actual.linkSync);
  root = mkdtempSync(join(tmpdir(), "deckview-thumb-"));
  vi.stubEnv("DATA_DIR", root);
  mkdirSync(join(root, "decks/d1/v1"), { recursive: true });
});

describe("thumbnail files", () => {
  it("finds nothing when there is no picture", () => {
    expect(findThumbnail(filePath)).toBeNull();
  });

  it("saves a webp next to the version files", () => {
    expect(saveThumbnail(filePath, Buffer.from("a"), "webp")).toBe("saved");
    const found = findThumbnail(filePath);
    expect(found?.path).toBe(join(root, "decks/d1/v1/thumb.webp"));
    expect(found?.type).toBe("webp");
    expect(typeof found?.stamp).toBe("number");
  });

  it("refuses a second picture", () => {
    saveThumbnail(filePath, Buffer.from("first"), "webp");
    expect(saveThumbnail(filePath, Buffer.from("second"), "png")).toBe(
      "exists",
    );
    const found = findThumbnail(filePath);
    expect(readFileSync(found?.path ?? "", "utf8")).toBe("first");
  });

  it("a save loses to a file that appeared first", () => {
    writeFileSync(join(root, "decks/d1/v1/thumb.webp"), "first");
    expect(saveThumbnail(filePath, Buffer.from("second"), "webp")).toBe(
      "exists",
    );
    expect(readFileSync(join(root, "decks/d1/v1/thumb.webp"), "utf8")).toBe(
      "first",
    );
    expect(existsSync(join(root, "tmp"))).toBe(false);
  });

  it("leaves nothing in tmp", () => {
    saveThumbnail(filePath, Buffer.from("a"), "png");
    expect(readdirSync(join(root, "tmp"))).toEqual([]);
  });

  it("remove then save gives a new stamp", () => {
    saveThumbnail(filePath, Buffer.from("a"), "webp");
    removeThumbnail(filePath);
    expect(findThumbnail(filePath)).toBeNull();
    expect(saveThumbnail(filePath, Buffer.from("b"), "png")).toBe("saved");
    expect(findThumbnail(filePath)?.type).toBe("png");
  });

  it("returns exists when the link finds the target taken", () => {
    vi.mocked(linkSync).mockImplementation(() => {
      throw Object.assign(new Error("taken"), { code: "EEXIST" });
    });
    expect(saveThumbnail(filePath, Buffer.from("a"), "webp")).toBe("exists");
    expect(readdirSync(join(root, "tmp"))).toEqual([]);
  });

  it("rethrows other link errors and leaves tmp empty", () => {
    vi.mocked(linkSync).mockImplementation(() => {
      throw Object.assign(new Error("denied"), { code: "EACCES" });
    });
    expect(() => saveThumbnail(filePath, Buffer.from("a"), "webp")).toThrow(
      "denied",
    );
    expect(readdirSync(join(root, "tmp"))).toEqual([]);
  });

  it("keeps one picture when the other type links first", async () => {
    const actual = await vi.importActual<typeof import("node:fs")>("node:fs");
    vi.mocked(linkSync).mockImplementation((from, to) => {
      writeFileSync(join(root, "decks/d1/v1/thumb.png"), "png first");
      actual.linkSync(from, to);
    });
    expect(saveThumbnail(filePath, Buffer.from("a"), "webp")).toBe("exists");
    expect(readdirSync(join(root, "decks/d1/v1"))).toEqual(["thumb.png"]);
    expect(readdirSync(join(root, "tmp"))).toEqual([]);
  });
});
