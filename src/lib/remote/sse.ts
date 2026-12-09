import type { RemoteEvent, Sink } from "./hub";

export const HEARTBEAT_MS = 20_000;

const HEADERS = {
  "content-type": "text/event-stream",
  "cache-control": "no-cache, no-transform",
  "x-accel-buffering": "no",
};

// One server-sent-events stream per open page. attach returns its detach
// function, or null when the room or key is wrong.
export function sseResponse(
  signal: AbortSignal,
  attach: (send: Sink) => (() => void) | null,
): Response {
  const encoder = new TextEncoder();
  let controller: ReadableStreamDefaultController<Uint8Array> | null = null;
  let stop = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start: (c) => {
      controller = c;
    },
    cancel: () => stop(),
  });
  const write = (text: string) => controller?.enqueue(encoder.encode(text));
  const send = (event: RemoteEvent) => {
    write(`data: ${JSON.stringify(event)}\n\n`);
    // Nothing follows an end: free the stream and its heartbeat at once.
    if (event.type === "ended") queueMicrotask(() => stop());
  };

  const detach = attach(send);
  if (!detach) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }
  const heartbeat = setInterval(() => write(": hb\n\n"), HEARTBEAT_MS);
  stop = () => {
    if (!controller) return;
    clearInterval(heartbeat);
    detach();
    const open = controller;
    controller = null;
    try {
      open.close();
    } catch {
      // Already closed by a cancel.
    }
  };
  if (signal.aborted) stop();
  else signal.addEventListener("abort", stop, { once: true });
  return new Response(stream, { headers: HEADERS });
}
