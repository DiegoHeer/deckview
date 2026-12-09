// Browser side: pictures picked or dropped together go up as one zip.
import { type Zippable, zipSync } from "fflate";
import {
  byNaturalName,
  isPictureName,
  picturesTitle,
} from "@/lib/formats/pictures";
import { MAX_UPLOAD_BYTES, ZIP_LIMITS } from "./limits";

export function splitPictures<T extends { name: string }>(
  files: T[],
): { pictures: T[]; others: T[] } {
  return {
    pictures: files.filter((f) => isPictureName(f.name)),
    others: files.filter((f) => !isPictureName(f.name)),
  };
}

export function checkPictures(files: { size: number }[]): string | null {
  const max = ZIP_LIMITS.maxFiles;
  if (files.length > max) {
    return `These ${files.length} pictures are too many for one deck. The limit is ${max.toLocaleString("en")}.`;
  }
  const total = files.reduce((sum, f) => sum + f.size, 0);
  return checkPicturesSize(files.length, total);
}

// Also run on the zip: its headers make it a little larger than the pictures.
export function checkPicturesSize(count: number, bytes: number): string | null {
  if (bytes <= MAX_UPLOAD_BYTES) return null;
  // Rounded up, so a total over the limit never reads "25 MB".
  const mb = Math.ceil(bytes / 1_048_576);
  return `These ${count} pictures are ${mb} MB together. The limit is 25 MB.`;
}

// Level 0: pictures are compressed already, so the zip only stores them.
export function zipPictures(files: { name: string; bytes: Uint8Array }[]): {
  name: string;
  bytes: Uint8Array<ArrayBuffer>;
} {
  const sorted = [...files].sort((a, b) => byNaturalName(a.name, b.name));
  const entries: Zippable = {};
  for (const file of sorted) {
    entries[freeName(file.name, entries)] = file.bytes;
  }
  const name = `${picturesTitle(files.map((f) => f.name))}.zip`;
  // fflate always builds a fresh ArrayBuffer; File needs that, not a shared one.
  const bytes = zipSync(entries, { level: 0 }) as Uint8Array<ArrayBuffer>;
  return { name, bytes };
}

export function picturesLabel(n: number): string {
  return n === 1 ? "1 picture" : `${n} pictures`;
}

// Two pictures from different folders can share a name; both must stay.
function freeName(name: string, taken: Zippable): string {
  if (!(name in taken)) return name;
  const dot = name.lastIndexOf(".");
  for (let n = 2; ; n++) {
    const candidate = `${name.slice(0, dot)} (${n})${name.slice(dot)}`;
    if (!(candidate in taken)) return candidate;
  }
}
