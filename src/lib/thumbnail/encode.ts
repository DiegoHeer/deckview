import { MAX_THUMB_BYTES } from "./image";

const MIN_THUMB_WIDTH = 160;
const SHRINK_FACTOR = 0.75;

export function smallerSize(
  width: number,
  height: number,
): { width: number; height: number } {
  return {
    width: Math.floor(width * SHRINK_FACTOR),
    height: Math.floor(height * SHRINK_FACTOR),
  };
}

// Safari ignores "image/webp" and answers PNG, which can be too big for a busy slide.
export async function encodeWithinLimit(
  canvas: HTMLCanvasElement,
): Promise<Blob> {
  let current = canvas;
  for (;;) {
    const blob = await encodeThumbnail(current);
    if (blob.size <= MAX_THUMB_BYTES) return blob;
    const { width, height } = smallerSize(current.width, current.height);
    if (width < MIN_THUMB_WIDTH)
      throw new Error("Thumbnail is too large to upload");
    current = scaledCopy(current, width, height);
  }
}

function scaledCopy(
  source: HTMLCanvasElement,
  width: number,
  height: number,
): HTMLCanvasElement {
  const copy = document.createElement("canvas");
  copy.width = width;
  copy.height = height;
  copy.getContext("2d")?.drawImage(source, 0, 0, width, height);
  return copy;
}

function encodeThumbnail(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("Could not encode thumbnail")),
      "image/webp",
      0.8,
    );
  });
}
