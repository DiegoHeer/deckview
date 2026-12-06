import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { UploadError } from "./errors";
import { makeZip } from "./test-zip";
import { extractZip } from "./zip";

let root: string;
let dest: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "deckview-zip-"));
  dest = join(root, "site");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof UploadError) return error.code;
    throw error;
  }
  return "no error";
}

function allPaths(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" });
}

describe("extractZip", () => {
  it("unpacks a zip with index.html at the root", async () => {
    const zip = makeZip([
      { name: "index.html", data: "<h1>hi</h1>" },
      { name: "a/b.css", data: "body{}", deflate: true },
    ]);
    const result = await extractZip(zip, dest);
    expect(result.files).toBe(2);
    expect(existsSync(join(dest, "index.html"))).toBe(true);
    expect(existsSync(join(dest, "a/b.css"))).toBe(true);
  });

  it("strips one top folder and skips Mac junk", async () => {
    const zip = makeZip([
      { name: "brand/" },
      { name: "brand/index.html", data: "x" },
      { name: "brand/css/a.css", data: "y" },
      { name: "brand/.DS_Store", data: "z" },
      { name: "__MACOSX/brand/._index.html", data: "junk" },
    ]);
    await extractZip(zip, dest);
    expect(existsSync(join(dest, "index.html"))).toBe(true);
    expect(existsSync(join(dest, "css/a.css"))).toBe(true);
    expect(allPaths(dest).some((p) => p.includes("__MACOSX"))).toBe(false);
    expect(allPaths(dest).some((p) => p.includes(".DS_Store"))).toBe(false);
  });

  it("needs index.html at the top or in one top folder", async () => {
    const deep = makeZip([{ name: "a/b/index.html", data: "x" }]);
    const twoFolders = makeZip([
      { name: "a/index.html", data: "x" },
      { name: "b/index.html", data: "x" },
    ]);
    expect(await codeOf(extractZip(deep, dest))).toBe("zip_no_index");
    expect(await codeOf(extractZip(twoFolders, dest))).toBe("zip_no_index");
  });

  it.each([
    ["a parent path", "../evil.html"],
    ["an absolute path", "/abs.html"],
    ["a backslash", "a\\b.html"],
  ])("rejects %s", async (_label, name) => {
    const zip = makeZip([
      { name: "index.html", data: "x" },
      { name, data: "evil" },
    ]);
    expect(await codeOf(extractZip(zip, dest))).toBe("zip_unsafe");
    expect(existsSync(join(root, "evil.html"))).toBe(false);
  });

  it("rejects a symlink", async () => {
    const zip = makeZip([
      { name: "index.html", data: "x" },
      { name: "link", data: "/etc/passwd", symlink: true },
    ]);
    expect(await codeOf(extractZip(zip, dest))).toBe("zip_unsafe");
  });

  it("rejects too many files", async () => {
    const zip = makeZip([
      { name: "index.html", data: "x" },
      { name: "a", data: "x" },
      { name: "b", data: "x" },
      { name: "c", data: "x" },
    ]);
    const limits = { maxFiles: 3, maxUnpackedBytes: 1e9 };
    expect(await codeOf(extractZip(zip, dest, limits))).toBe(
      "zip_too_many_files",
    );
  });

  it("rejects too many unpacked bytes", async () => {
    const zip = makeZip([
      { name: "index.html", data: "x".repeat(2000), deflate: true },
    ]);
    const limits = { maxFiles: 10, maxUnpackedBytes: 1000 };
    expect(await codeOf(extractZip(zip, dest, limits))).toBe("zip_too_large");
  });

  it("rejects a path that is both a file and a folder", async () => {
    const zip = makeZip([
      { name: "index.html", data: "x" },
      { name: "a", data: "file" },
      { name: "a/b.css", data: "y" },
    ]);
    expect(await codeOf(extractZip(zip, dest))).toBe("zip_broken");
  });

  it("rejects bytes that are not a zip", async () => {
    const junk = Buffer.from("this is not a zip file at all, sorry");
    expect(await codeOf(extractZip(junk, dest))).toBe("zip_broken");
  });
});
