import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { UploadError } from "./errors";
import { makeZip } from "./test-zip";
import { extractPictures, extractZip, zipKind } from "./zip";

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

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const png = (marker: string) =>
  Buffer.concat([Buffer.from(PNG), Buffer.from(marker)]);
const jpeg = (marker: string) =>
  Buffer.concat([Buffer.from(JPEG), Buffer.from(marker)]);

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

  it("rejects an entry name that is too long", async () => {
    const zip = makeZip([
      { name: "index.html", data: "x" },
      { name: `${"a".repeat(300)}.css`, data: "y" },
    ]);
    expect(await codeOf(extractZip(zip, dest))).toBe("zip_broken");
  });

  it("rejects bytes that are not a zip", async () => {
    const junk = Buffer.from("this is not a zip file at all, sorry");
    expect(await codeOf(extractZip(junk, dest))).toBe("zip_broken");
  });

  it.skipIf(process.getuid?.() === 0)(
    "lets a disk or permission error through as a server error",
    async () => {
      mkdirSync(dest);
      chmodSync(dest, 0o500);
      const zip = makeZip([{ name: "index.html", data: "x" }]);
      const error = await extractZip(zip, dest).catch((e: unknown) => e);
      expect(error).not.toBeInstanceOf(UploadError);
      expect(error).toMatchObject({ code: "EACCES" });
    },
  );

  it("keeps the reason a zip is broken", async () => {
    const junk = Buffer.from("this is not a zip file at all, sorry");
    await expect(extractZip(junk, dest)).rejects.toMatchObject({
      cause: expect.any(Error),
    });
  });
});

describe("zipKind", () => {
  it("keeps the website rule first", async () => {
    const site = makeZip([{ name: "index.html", data: "x" }]);
    const mixed = makeZip([
      { name: "index.html", data: "x" },
      { name: "a.png", data: png("a") },
    ]);
    expect(await zipKind(site)).toBe("zip");
    expect(await zipKind(mixed)).toBe("zip");
  });

  it("knows a zip of only pictures, in any folder", async () => {
    const zip = makeZip([
      { name: "export/" },
      { name: "export/Slides/" },
      { name: "export/Slides/1.png", data: png("1") },
      { name: "export/Slides/2.png", data: png("2") },
      { name: "export/Slides/3.png", data: png("3") },
    ]);
    expect(await zipKind(zip)).toBe("photos");
  });

  it("skips Windows and Mac junk next to the pictures", async () => {
    const zip = makeZip([
      { name: "a.png", data: png("a") },
      { name: "b.PNG", data: png("b") },
      { name: "Thumbs.db", data: "junk" },
      { name: "x/desktop.ini", data: "junk" },
      { name: "__MACOSX/._a.png", data: "junk" },
    ]);
    expect(await zipKind(zip)).toBe("photos");
  });

  it("refuses anything else", async () => {
    const withText = makeZip([
      { name: "a.png", data: png("a") },
      { name: "notes.txt", data: "x" },
    ]);
    expect(await codeOf(zipKind(withText))).toBe("zip_no_index");
    expect(await codeOf(zipKind(makeZip([])))).toBe("zip_no_index");
  });
});

describe("extractPictures", () => {
  it("numbers the pictures in natural name order", async () => {
    const zip = makeZip([
      { name: "slide10.png", data: png("ten") },
      { name: "Slide2.PNG", data: png("two") },
      { name: "slide1.png", data: png("one"), deflate: true },
    ]);
    const result = await extractPictures(zip, dest);
    expect(result.files).toBe(3);
    expect(allPaths(dest).sort()).toEqual(["0001.png", "0002.png", "0003.png"]);
    expect(readFileSync(join(dest, "0001.png"))).toEqual(png("one"));
    expect(readFileSync(join(dest, "0002.png"))).toEqual(png("two"));
    expect(readFileSync(join(dest, "0003.png"))).toEqual(png("ten"));
  });

  it("takes the ending from the bytes", async () => {
    const zip = makeZip([{ name: "photo.png", data: jpeg("j") }]);
    await extractPictures(zip, dest);
    expect(allPaths(dest)).toEqual(["0001.jpg"]);
  });

  it("names a file that is not a picture", async () => {
    const zip = makeZip([
      { name: "a.png", data: png("a") },
      { name: "x/bad.png", data: "<html>" },
    ]);
    await expect(extractPictures(zip, dest)).rejects.toMatchObject({
      code: "photo_broken",
      message:
        "bad.png in the .zip is not a .jpg, .png, .webp or .gif picture.",
    });
  });

  it("keeps the zip limits", async () => {
    const zip = makeZip(
      Array.from({ length: 4 }, (_, i) => ({
        name: `${i}.png`,
        data: png(""),
      })),
    );
    const limits = { maxFiles: 3, maxUnpackedBytes: 1e9 };
    expect(await codeOf(extractPictures(zip, dest, limits))).toBe(
      "zip_too_many_files",
    );
  });
});
