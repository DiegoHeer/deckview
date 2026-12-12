import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logger } from "@/lib/log";
import { resolveDeckFile } from "./resolve";

afterEach(() => vi.restoreAllMocks());

let root: string;
let site: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "deckview-resolve-"));
  site = join(root, "site");
  mkdirSync(join(site, "sub"), { recursive: true });
  writeFileSync(join(site, "index.html"), "<p>home</p>");
  writeFileSync(join(site, "sub", "index.html"), "<p>sub</p>");
  writeFileSync(join(site, "My Image.png"), "png");
  writeFileSync(join(root, "secret.txt"), "secret");
});

describe("resolveDeckFile", () => {
  it("finds files and folder index pages", () => {
    expect(resolveDeckFile(site, ["index.html"])).toBe(
      join(site, "index.html"),
    );
    expect(resolveDeckFile(site, ["sub"])).toBe(
      join(site, "sub", "index.html"),
    );
    expect(resolveDeckFile(site, ["My Image.png"])).toBe(
      join(site, "My Image.png"),
    );
  });

  it("rejects segments that could leave the site folder", () => {
    for (const segments of [
      [".."],
      ["..", "secret.txt"],
      ["."],
      ["sub/../../secret.txt"],
      ["a\\b"],
      ["a\0"],
      [""],
      [],
    ]) {
      expect(resolveDeckFile(site, segments)).toBeNull();
    }
  });

  it("rejects missing files", () => {
    expect(resolveDeckFile(site, ["nope.html"])).toBeNull();
    expect(resolveDeckFile(join(root, "missing"), ["index.html"])).toBeNull();
  });

  it("rejects a symlink that points outside", () => {
    symlinkSync(join(root, "secret.txt"), join(site, "leak"));
    expect(resolveDeckFile(site, ["leak"])).toBeNull();
  });

  it("answers a missing file without a log", () => {
    const spy = vi.spyOn(logger("deck-serve"), "warn");
    expect(resolveDeckFile(site, ["nope.css"])).toBeNull();
    expect(resolveDeckFile(site, ["index.html", "x"])).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });

  it("logs a file it cannot read", () => {
    symlinkSync("loop", join(site, "loop"));
    const spy = vi.spyOn(logger("deck-serve"), "warn");
    expect(resolveDeckFile(site, ["loop"])).toBeNull();
    expect(spy).toHaveBeenCalledWith(
      { err: expect.objectContaining({ code: "ELOOP" }) },
      "Could not read a deck file",
    );
  });
});
