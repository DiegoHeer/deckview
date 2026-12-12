import { createWriteStream, mkdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import yauzl, { type Entry, type ZipFile } from "yauzl";
import {
  byNaturalName,
  isPictureName,
  pictureType,
} from "@/lib/formats/pictures";
import { UploadError } from "./errors";
import { ZIP_LIMITS, type ZipLimits } from "./limits";

const UNSAFE_NAME =
  /^(invalid characters in fileName|absolute path|invalid relative path)/;
const FILE_TYPE_MASK = 0o170000;
const SYMLINK = 0o120000;

export async function extractZip(
  bytes: Uint8Array,
  destDir: string,
  limits: ZipLimits = ZIP_LIMITS,
): Promise<{ files: number; bytes: number }> {
  return withZip(bytes, async (zip) => {
    const entries = await checkedEntries(zip, limits);
    const prefix = stripPrefix(entries.map((e) => e.fileName));
    const written = await writeEntries(zip, entries, prefix, destDir, limits);
    return { files: entries.length, bytes: written };
  });
}

// A website wins: a zip with an index.html stays a site, pictures or not.
export async function zipKind(bytes: Uint8Array): Promise<"zip" | "photos"> {
  const names = await withZip(bytes, async (zip) =>
    (await readEntries(zip))
      .filter((e) => !isIgnored(e))
      .map((e) => e.fileName),
  );
  if (sitePrefix(names) !== null) return "zip";
  if (names.length > 0 && names.every(isPictureName)) return "photos";
  throw new UploadError("zip_no_index");
}

export async function extractPictures(
  bytes: Uint8Array,
  destDir: string,
  limits: ZipLimits = ZIP_LIMITS,
): Promise<{ files: number; bytes: number }> {
  return withZip(bytes, async (zip) => {
    const entries = await checkedEntries(zip, limits);
    entries.sort((a, b) => byNaturalName(a.fileName, b.fileName));
    mkdirSync(destDir, { recursive: true });
    const count = unpackedCounter(limits);
    for (const [i, entry] of entries.entries()) {
      const data = await readEntry(zip, entry, count.stream());
      const type = pictureType(data);
      if (!type) throw notAPicture(entry.fileName);
      const name = `${String(i + 1).padStart(4, "0")}.${type}`;
      writeFileSync(join(destDir, name), data);
    }
    return { files: entries.length, bytes: count.total() };
  });
}

function notAPicture(path: string): UploadError {
  return new UploadError("photo_broken", {
    message: `${basename(path)} in the .zip is not a .jpg, .png, .webp or .gif picture.`,
  });
}

async function withZip<T>(
  bytes: Uint8Array,
  use: (zip: ZipFile) => Promise<T>,
): Promise<T> {
  const zip = await open(bytes);
  try {
    return await use(zip);
  } finally {
    zip.close();
  }
}

async function checkedEntries(
  zip: ZipFile,
  limits: ZipLimits,
): Promise<Entry[]> {
  const entries = (await readEntries(zip)).filter((e) => !isIgnored(e));
  checkEntries(entries, limits);
  return entries;
}

function open(bytes: Uint8Array): Promise<ZipFile> {
  return new Promise((done, fail) => {
    yauzl.fromBuffer(
      Buffer.from(bytes),
      {
        lazyEntries: true,
        autoClose: false,
        validateEntrySizes: true,
        strictFileNames: true,
      },
      (error, zip) => (error ? fail(asZipError(error)) : done(zip)),
    );
  });
}

function readEntries(zip: ZipFile): Promise<Entry[]> {
  return new Promise((done, fail) => {
    const entries: Entry[] = [];
    zip.on("entry", (entry: Entry) => {
      entries.push(entry);
      zip.readEntry();
    });
    zip.on("end", () => done(entries));
    zip.on("error", (error: Error) => fail(asZipError(error)));
    zip.readEntry();
  });
}

const JUNK_FILES = new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);

function isIgnored(entry: Entry): boolean {
  const name = entry.fileName;
  return (
    name.endsWith("/") ||
    name.startsWith("__MACOSX/") ||
    JUNK_FILES.has(name.split("/").at(-1) ?? "")
  );
}

function checkEntries(entries: Entry[], limits: ZipLimits): void {
  for (const entry of entries) {
    const mode = entry.externalFileAttributes >>> 16;
    if ((mode & FILE_TYPE_MASK) === SYMLINK)
      throw new UploadError("zip_unsafe");
    if (entry.isEncrypted()) throw new UploadError("zip_broken");
  }
  if (entries.length > limits.maxFiles) {
    throw new UploadError("zip_too_many_files");
  }
  const declared = entries.reduce((n, e) => n + e.uncompressedSize, 0);
  if (declared > limits.maxUnpackedBytes)
    throw new UploadError("zip_too_large");
}

function stripPrefix(names: string[]): string {
  const prefix = sitePrefix(names);
  if (prefix === null) throw new UploadError("zip_no_index");
  return prefix;
}

function sitePrefix(names: string[]): string | null {
  if (names.includes("index.html")) return "";
  const top = names[0]?.split("/")[0];
  const prefix = `${top}/`;
  const oneFolder = names.every((name) => name.startsWith(prefix));
  if (top && oneFolder && names.includes(`${prefix}index.html`)) return prefix;
  return null;
}

async function writeEntries(
  zip: ZipFile,
  entries: Entry[],
  prefix: string,
  destDir: string,
  limits: ZipLimits,
): Promise<number> {
  const root = resolve(destDir);
  const count = unpackedCounter(limits);
  for (const entry of entries) {
    const target = resolve(root, entry.fileName.slice(prefix.length));
    if (!target.startsWith(root + sep)) throw new UploadError("zip_unsafe");
    try {
      mkdirSync(dirname(target), { recursive: true });
      await pipeline(
        await openStream(zip, entry),
        count.stream(),
        createWriteStream(target),
      );
    } catch (error) {
      throw asZipError(error);
    }
  }
  return count.total();
}

async function readEntry(
  zip: ZipFile,
  entry: Entry,
  counter: Transform,
): Promise<Buffer> {
  const chunks: Buffer[] = [];
  try {
    await pipeline(await openStream(zip, entry), counter, async (source) => {
      for await (const chunk of source) chunks.push(chunk);
    });
  } catch (error) {
    throw asZipError(error);
  }
  return Buffer.concat(chunks);
}

// The declared sizes can lie, so the bytes are counted as they unpack.
function unpackedCounter(limits: ZipLimits) {
  let total = 0;
  return {
    total: () => total,
    stream: () =>
      new Transform({
        transform(chunk: Buffer, _encoding, next) {
          total += chunk.length;
          if (total > limits.maxUnpackedBytes) {
            next(new UploadError("zip_too_large"));
          } else {
            next(null, chunk);
          }
        },
      }),
  };
}

function openStream(
  zip: ZipFile,
  entry: Entry,
): Promise<NodeJS.ReadableStream> {
  return new Promise((done, fail) => {
    zip.openReadStream(entry, (error, stream) =>
      error ? fail(error) : done(stream),
    );
  });
}

// Bad entry paths cause these; any other errno is the server's own fault.
const ZIP_PATH_FAULTS = new Set([
  "EEXIST",
  "EISDIR",
  "ENAMETOOLONG",
  "ENOTDIR",
]);
const ERRNO_CODE = /^E[A-Z]+$/;

function isServerFault(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = (error as NodeJS.ErrnoException).code ?? "";
  return ERRNO_CODE.test(code) && !ZIP_PATH_FAULTS.has(code);
}

function asZipError(error: unknown): unknown {
  if (error instanceof UploadError || isServerFault(error)) return error;
  const message = error instanceof Error ? error.message : "";
  return new UploadError(
    UNSAFE_NAME.test(message) ? "zip_unsafe" : "zip_broken",
    { cause: error },
  );
}
