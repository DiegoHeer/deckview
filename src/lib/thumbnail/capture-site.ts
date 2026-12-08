import { type CaptureReply, isCaptureReply } from "@/lib/deck-serve/protocol";
import { DECK_SANDBOX } from "@/lib/deck-serve/sandbox";
import { thumbScale } from "./capture-pdf";
import { encodeWithinLimit } from "./encode";

const FRAME_WIDTH = 1280;
const FRAME_HEIGHT = 720;
// A deck whose nav script never runs should not hold the maker for its whole time limit.
const REPLY_LIMIT_MS = 8_000;
const MAX_REPLY_BYTES = 8 * 1024 * 1024;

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
  frame.inert = true;
  frame.referrerPolicy = "no-referrer";
  // In the viewport but unseen: browsers pause off-screen frames and lazy images.
  frame.style.cssText = `position:fixed;left:0;top:0;width:${FRAME_WIDTH}px;height:${FRAME_HEIGHT}px;border:0;opacity:0;pointer-events:none;z-index:-1`;
  frame.src = src;
  document.body.append(frame);
  return frame;
}

function askForCapture(
  frame: HTMLIFrameElement,
  signal: AbortSignal,
): Promise<CaptureReply> {
  return new Promise((resolve, reject) => {
    let replyTimer: ReturnType<typeof setTimeout> | undefined;
    const onLoad = () => {
      frame.contentWindow?.postMessage({ type: "dv:capture" }, "*");
      clearTimeout(replyTimer);
      replyTimer = setTimeout(() => {
        stop();
        reject(new Error("The deck did not answer"));
      }, REPLY_LIMIT_MS);
    };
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
      clearTimeout(replyTimer);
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
  if (blob.size > MAX_REPLY_BYTES)
    throw new Error("The deck sent too big a picture");
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, thumbScale(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(bitmap.width * scale);
  canvas.height = Math.floor(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}
