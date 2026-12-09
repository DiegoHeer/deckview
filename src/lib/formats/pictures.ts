// Shared by server and browser code: no Node imports here.
export const PICTURE_ENDINGS = ["jpg", "jpeg", "png", "webp", "gif"] as const;

export type PictureType = "jpg" | "png" | "webp" | "gif";

export function isPictureName(name: string): boolean {
  const dot = name.lastIndexOf(".");
  if (dot === -1) return false;
  const ending = name.slice(dot + 1).toLowerCase();
  return (PICTURE_ENDINGS as readonly string[]).includes(ending);
}

function startsWith(bytes: Uint8Array, at: number, sign: number[] | string) {
  const values =
    typeof sign === "string" ? [...sign].map((c) => c.charCodeAt(0)) : sign;
  return values.every((v, i) => bytes[at + i] === v);
}

// The stored ending comes from these bytes, never from the upload name.
export function pictureType(bytes: Uint8Array): PictureType | null {
  if (startsWith(bytes, 0, [0xff, 0xd8, 0xff])) return "jpg";
  if (startsWith(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return "png";
  if (startsWith(bytes, 0, "GIF87a") || startsWith(bytes, 0, "GIF89a"))
    return "gif";
  if (startsWith(bytes, 0, "RIFF") && startsWith(bytes, 8, "WEBP"))
    return "webp";
  return null;
}

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

export function byNaturalName(a: string, b: string): number {
  return collator.compare(a, b);
}

export function picturesTitle(names: string[]): string {
  const first = [...names].sort(byNaturalName)[0] ?? "";
  const base = first.slice(first.lastIndexOf("/") + 1);
  const dot = base.lastIndexOf(".");
  const stem = dot === -1 ? base : base.slice(0, dot);
  return stem.replace(/[\d\s._-]+$/, "") || "Pictures";
}
