import { afterEach, describe, expect, it, vi } from "vitest";
import type { Sink } from "./hub";
import { HEARTBEAT_MS, sseResponse } from "./sse";

const decoder = new TextDecoder();

async function readChunk(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  const chunk = await reader?.read();
  reader?.releaseLock();
  return decoder.decode(chunk?.value);
}

afterEach(() => vi.useRealTimers());

describe("sseResponse", () => {
  it("streams events as data lines", async () => {
    const response = sseResponse(new AbortController().signal, (send) => {
      send({ type: "paired" });
      return () => {};
    });
    expect(response.headers.get("content-type")).toBe("text/event-stream");
    expect(response.headers.get("cache-control")).toBe(
      "no-cache, no-transform",
    );
    expect(response.headers.get("x-accel-buffering")).toBe("no");
    expect(await readChunk(response)).toBe('data: {"type":"paired"}\n\n');
  });

  it("answers 404 when attach refuses", async () => {
    const response = sseResponse(new AbortController().signal, () => null);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "not_found" });
  });

  it("sends a heartbeat", async () => {
    vi.useFakeTimers();
    const response = sseResponse(new AbortController().signal, () => () => {});
    vi.advanceTimersByTime(HEARTBEAT_MS);
    expect(await readChunk(response)).toBe(": hb\n\n");
  });

  it("detaches and stops the heartbeat on abort", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const detach = vi.fn();
    let send: Sink = () => {};
    const response = sseResponse(controller.signal, (s) => {
      send = s;
      return detach;
    });
    controller.abort();
    expect(detach).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(HEARTBEAT_MS);
    send({ type: "ended" });
    const reader = response.body?.getReader();
    expect((await reader?.read())?.done).toBe(true);
  });
});
