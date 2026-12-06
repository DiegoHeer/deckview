import { createWriteStream, mkdirSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import yauzl, { type Entry, type ZipFile } from "yauzl";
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
  const zip = await open(bytes);
  try {
    const entries = (await readEntries(zip)).filter((e) => !isIgnored(e));
    checkEntries(entries, limits);
    const prefix = stripPrefix(entries.map((e) => e.fileName));
    const written = await writeEntries(zip, entries, prefix, destDir, limits);
    return { files: entries.length, bytes: written };
  } finally {
    zip.close();
  }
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

function isIgnored(entry: Entry): boolean {
  const name = entry.fileName;
  return (
    name.endsWith("/") ||
    name.startsWith("__MACOSX/") ||
    name.split("/").at(-1) === ".DS_Store"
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
  if (names.includes("index.html")) return "";
  const top = names[0]?.split("/")[0];
  const prefix = `${top}/`;
  const oneFolder = names.every((name) => name.startsWith(prefix));
  if (top && oneFolder && names.includes(`${prefix}index.html`)) return prefix;
  throw new UploadError("zip_no_index");
}

async function writeEntries(
  zip: ZipFile,
  entries: Entry[],
  prefix: string,
  destDir: string,
  limits: ZipLimits,
): Promise<number> {
  const root = resolve(destDir);
  let total = 0;
  const counter = () =>
    new Transform({
      transform(chunk: Buffer, _encoding, next) {
        total += chunk.length;
        if (total > limits.maxUnpackedBytes) {
          next(new UploadError("zip_too_large"));
        } else {
          next(null, chunk);
        }
      },
    });

  for (const entry of entries) {
    const target = resolve(root, entry.fileName.slice(prefix.length));
    if (!target.startsWith(root + sep)) throw new UploadError("zip_unsafe");
    try {
      mkdirSync(dirname(target), { recursive: true });
      await pipeline(
        await openStream(zip, entry),
        counter(),
        createWriteStream(target),
      );
    } catch (error) {
      throw asZipError(error);
    }
  }
  return total;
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

function asZipError(error: unknown): UploadError {
  if (error instanceof UploadError) return error;
  const message = error instanceof Error ? error.message : "";
  return new UploadError(
    UNSAFE_NAME.test(message) ? "zip_unsafe" : "zip_broken",
  );
}
