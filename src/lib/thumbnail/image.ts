export type ThumbType = "webp" | "png";

export const MAX_THUMB_BYTES = 524_288;
export const MAX_THUMB_WIDTH = 1280;
export const MAX_THUMB_HEIGHT = 720;

type Size = { width: number; height: number };

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_HEADER_LENGTH = 24;
const WEBP_CHUNK_START = 20;

function hasBytesAt(bytes: Uint8Array, offset: number, expected: number[]) {
  return expected.every((value, i) => bytes[offset + i] === value);
}

function hasTextAt(bytes: Uint8Array, offset: number, text: string) {
  return hasBytesAt(
    bytes,
    offset,
    [...text].map((c) => c.charCodeAt(0)),
  );
}

function readUint32BE(bytes: Uint8Array, offset: number) {
  return new DataView(bytes.buffer, bytes.byteOffset).getUint32(offset);
}

function readUintLE(bytes: Uint8Array, offset: number, length: number) {
  let value = 0;
  for (let i = length - 1; i >= 0; i--) value = value * 256 + bytes[offset + i];
  return value;
}

function readPngSize(bytes: Uint8Array): Size | null {
  if (bytes.length < PNG_HEADER_LENGTH) return null;
  if (!hasBytesAt(bytes, 0, PNG_SIGNATURE) || !hasTextAt(bytes, 12, "IHDR"))
    return null;
  return { width: readUint32BE(bytes, 16), height: readUint32BE(bytes, 20) };
}

function readWebpSize(bytes: Uint8Array): Size | null {
  if (bytes.length < WEBP_CHUNK_START) return null;
  if (!hasTextAt(bytes, 0, "RIFF") || !hasTextAt(bytes, 8, "WEBP")) return null;
  if (hasTextAt(bytes, 12, "VP8 ")) return readLossySize(bytes);
  if (hasTextAt(bytes, 12, "VP8L")) return readLosslessSize(bytes);
  if (hasTextAt(bytes, 12, "VP8X")) return readExtendedSize(bytes);
  return null;
}

function readLossySize(bytes: Uint8Array): Size | null {
  if (bytes.length < 30) return null;
  if (!hasBytesAt(bytes, 23, [0x9d, 0x01, 0x2a])) return null;
  return {
    width: readUintLE(bytes, 26, 2) & 0x3fff,
    height: readUintLE(bytes, 28, 2) & 0x3fff,
  };
}

function readLosslessSize(bytes: Uint8Array): Size | null {
  if (bytes.length < 25) return null;
  if (bytes[20] !== 0x2f) return null;
  const packed = readUintLE(bytes, 21, 4);
  return {
    width: (packed & 0x3fff) + 1,
    height: ((packed >>> 14) & 0x3fff) + 1,
  };
}

function readExtendedSize(bytes: Uint8Array): Size | null {
  if (bytes.length < 30) return null;
  return {
    width: readUintLE(bytes, 24, 3) + 1,
    height: readUintLE(bytes, 27, 3) + 1,
  };
}

function fitsLimits({ width, height }: Size) {
  return (
    width > 0 &&
    height > 0 &&
    width <= MAX_THUMB_WIDTH &&
    height <= MAX_THUMB_HEIGHT
  );
}

export function checkThumbnail(bytes: Uint8Array): ThumbType | null {
  if (bytes.length > MAX_THUMB_BYTES) return null;
  const pngSize = readPngSize(bytes);
  if (pngSize) return fitsLimits(pngSize) ? "png" : null;
  const webpSize = readWebpSize(bytes);
  if (webpSize) return fitsLimits(webpSize) ? "webp" : null;
  return null;
}
