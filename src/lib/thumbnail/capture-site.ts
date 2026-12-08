import { type CaptureReply, isCaptureReply } from "@/lib/deck-serve/protocol";
import { DECK_SANDBOX } from "@/lib/deck-serve/sandbox";
import { encodeWithinLimit } from "./encode";

const FRAME_WIDTH = 1280;
const FRAME_HEIGHT = 720;

// The deck runs in an opaque origin, so only the deck itself can read its pixels.
export async function captureSiteThumbnail(
  src: string,
  signal: AbortSignal,
): Promise<Blob> {
  signal.throwIfAborted();
  const frame = hiddenDeckFrame(src);
  try {
    const reply = await askForCapture(frame, signal);
    if (reply.type === "dv:capture-failed")
      throw new Error("The deck could not capture itself");
    return await encodeWithinLimit(await canvasOf(reply.blob));
  } finally {
    frame.remove();
  }
}

function hiddenDeckFrame(src: string): HTMLIFrameElement {
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", DECK_SANDBOX);
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.referrerPolicy = "no-referrer";
  frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${FRAME_WIDTH}px;height:${FRAME_HEIGHT}px;border:0`;
  frame.src = src;
  document.body.append(frame);
  return frame;
}

function askForCapture(
  frame: HTMLIFrameElement,
  signal: AbortSignal,
): Promise<CaptureReply> {
  return new Promise((resolve, reject) => {
    const onLoad = () =>
      frame.contentWindow?.postMessage({ type: "dv:capture" }, "*");
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.contentWindow) return;
      if (!isCaptureReply(event.data)) return;
      stop();
      resolve(event.data);
    };
    const onAbort = () => {
      stop();
      reject(signal.reason);
    };
    const stop = () => {
      frame.removeEventListener("load", onLoad);
      window.removeEventListener("message", onMessage);
      signal.removeEventListener("abort", onAbort);
    };
    frame.addEventListener("load", onLoad);
    window.addEventListener("message", onMessage);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

async function canvasOf(blob: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvas;
}
