import { thumbScale } from "./capture-pdf";
import { encodeWithinLimit } from "./encode";

export function thumbSize(
  width: number,
  height: number,
): { width: number; height: number } {
  const scale = thumbScale(width, height);
  // A very thin picture must not round to 0 pixels: that canvas cannot be encoded.
  return {
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)),
  };
}

export async function captureImageThumbnail(
  src: string,
  signal: AbortSignal,
): Promise<Blob> {
  signal.throwIfAborted();
  const picture = await loadPicture(src, signal);
  const size = thumbSize(picture.naturalWidth, picture.naturalHeight);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  canvas.getContext("2d")?.drawImage(picture, 0, 0, size.width, size.height);
  signal.throwIfAborted();
  return encodeWithinLimit(canvas);
}

// Deck files send an open allow-origin, so an anonymous load keeps the canvas readable.
function loadPicture(
  src: string,
  signal: AbortSignal,
): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const picture = new Image();
    picture.crossOrigin = "anonymous";
    const stop = () => {
      picture.src = "";
      reject(signal.reason);
    };
    const settle = () => signal.removeEventListener("abort", stop);
    signal.addEventListener("abort", stop, { once: true });
    picture.onload = () => {
      settle();
      resolve(picture);
    };
    picture.onerror = () => {
      settle();
      reject(new Error("Could not load the picture"));
    };
    picture.src = src;
  });
}
