import { describe, expect, it } from "vitest";
import { checkThumbnail, MAX_THUMB_BYTES } from "./image";

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));
const le = (value: number, bytes: number) =>
  Array.from({ length: bytes }, (_, i) => (value >>> (8 * i)) & 0xff);
const be = (value: number) => le(value, 4).reverse();

function png(width: number, height: number) {
  return Uint8Array.from([
    0x89,
    ...ascii("PNG"),
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...be(13),
    ...ascii("IHDR"),
    ...be(width),
    ...be(height),
    8,
    6,
    0,
    0,
    0,
  ]);
}

type WebpKind = "VP8 " | "VP8L" | "VP8X";

function webpPayload(kind: WebpKind, width: number, height: number) {
  if (kind === "VP8 ") {
    return [0, 0, 0, 0x9d, 0x01, 0x2a, ...le(width, 2), ...le(height, 2)];
  }
  if (kind === "VP8L") {
    const packed = (width - 1) | ((height - 1) << 14);
    return [0x2f, ...le(packed, 4)];
  }
  return [0, 0, 0, 0, ...le(width - 1, 3), ...le(height - 1, 3)];
}

function webp(kind: WebpKind, width: number, height: number) {
  const payload = webpPayload(kind, width, height);
  return Uint8Array.from([
    ...ascii("RIFF"),
    ...le(4 + 8 + payload.length, 4),
    ...ascii("WEBP"),
    ...ascii(kind),
    ...le(payload.length, 4),
    ...payload,
  ]);
}

function padTo(bytes: Uint8Array, size: number) {
  const padded = new Uint8Array(size);
  padded.set(bytes);
  return padded;
}

describe("checkThumbnail", () => {
  it("accepts a 640x360 png", () => {
    expect(checkThumbnail(png(640, 360))).toBe("png");
  });

  it.each(["VP8 ", "VP8L", "VP8X"] as const)(
    "accepts a 640x360 webp (%s)",
    (kind) => {
      expect(checkThumbnail(webp(kind, 640, 360))).toBe("webp");
    },
  );

  it("accepts the largest allowed size", () => {
    expect(checkThumbnail(png(1280, 720))).toBe("png");
    expect(checkThumbnail(webp("VP8L", 1280, 720))).toBe("webp");
  });

  it("refuses a 1281x720 png", () => {
    expect(checkThumbnail(png(1281, 720))).toBeNull();
  });

  it.each(["VP8 ", "VP8L", "VP8X"] as const)(
    "refuses a 1280x721 webp (%s)",
    (kind) => {
      expect(checkThumbnail(webp(kind, 1280, 721))).toBeNull();
    },
  );

  it("refuses a zero-sized png", () => {
    expect(checkThumbnail(png(0, 360))).toBeNull();
  });

  it("refuses more than 512 KB", () => {
    expect(checkThumbnail(padTo(png(640, 360), MAX_THUMB_BYTES))).toBe("png");
    expect(
      checkThumbnail(padTo(png(640, 360), MAX_THUMB_BYTES + 1)),
    ).toBeNull();
  });

  it("refuses a jpeg", () => {
    const jpeg = Uint8Array.from([
      0xff,
      0xd8,
      0xff,
      0xe0,
      ...new Array(40).fill(0),
    ]);
    expect(checkThumbnail(jpeg)).toBeNull();
  });

  it("refuses an empty body", () => {
    expect(checkThumbnail(new Uint8Array())).toBeNull();
  });

  it("refuses a truncated png header", () => {
    expect(checkThumbnail(png(640, 360).slice(0, 20))).toBeNull();
  });

  it("refuses a truncated webp header", () => {
    expect(checkThumbnail(webp("VP8X", 640, 360).slice(0, 28))).toBeNull();
  });
});
