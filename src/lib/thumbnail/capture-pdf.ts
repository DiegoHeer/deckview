import type { PDFDocumentProxy } from "pdfjs-dist";
import { loadPdf } from "@/lib/pdfjs";
import { MAX_THUMB_BYTES, MAX_THUMB_HEIGHT } from "./image";

export const THUMB_WIDTH = 640;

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

export function thumbScale(pageWidth: number, pageHeight: number): number {
  return Math.min(THUMB_WIDTH / pageWidth, MAX_THUMB_HEIGHT / pageHeight);
}

export async function capturePdfThumbnail(
  src: string,
  signal: AbortSignal,
): Promise<Blob> {
  signal.throwIfAborted();
  const loading = loadPdf(src);
  const stopLoading = () => loading.destroy();
  signal.addEventListener("abort", stopLoading, { once: true });
  try {
    const pdf = await loading.promise;
    const canvas = await drawFirstPage(pdf, signal);
    signal.throwIfAborted();
    return await encodeWithinLimit(canvas);
  } finally {
    signal.removeEventListener("abort", stopLoading);
    loading.destroy();
  }
}

async function drawFirstPage(
  pdf: PDFDocumentProxy,
  signal: AbortSignal,
): Promise<HTMLCanvasElement> {
  const page = await pdf.getPage(1);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({
    scale: thumbScale(base.width, base.height),
  });
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const render = page.render({ canvas, viewport });
  const cancel = () => render.cancel();
  signal.addEventListener("abort", cancel, { once: true });
  try {
    await render.promise;
  } finally {
    signal.removeEventListener("abort", cancel);
    page.cleanup();
  }
  return canvas;
}

// Safari ignores "image/webp" and answers PNG, which can be too big for a busy slide.
async function encodeWithinLimit(canvas: HTMLCanvasElement): Promise<Blob> {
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
