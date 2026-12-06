import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { resolveDeckFile } from "./resolve";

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
});
