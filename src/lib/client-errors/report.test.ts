import { afterEach, describe, expect, it, vi } from "vitest";
import { MAX_REPORT_BYTES } from "./receive";
import { reportClientError } from "./report";

afterEach(() => vi.unstubAllGlobals());

function stubFetch(result: Promise<Response>) {
  const fetch = vi.fn(() => result);
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("reportClientError", () => {
  it("sends the source, message and stack", () => {
    const fetch = stubFetch(Promise.resolve(new Response(null)));
    const error = new Error("boom");
    reportClientError("pdf-slide", error);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/client-errors");
    expect(JSON.parse(String(init.body))).toEqual({
      source: "pdf-slide",
      message: "boom",
      stack: error.stack?.slice(0, 2000),
    });
  });

  it("sends a thrown value that is not an Error as text", () => {
    const fetch = stubFetch(Promise.resolve(new Response(null)));
    reportClientError("thumbnail", "upload got 500");
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      source: "thumbnail",
      message: "upload got 500",
    });
  });

  it("cuts a long message and stack so the server takes the report", () => {
    const fetch = stubFetch(Promise.resolve(new Response(null)));
    const error = new Error("m".repeat(900));
    error.stack = "s".repeat(20_000);
    reportClientError("pdf-slide", error);
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    const sent = JSON.parse(String(init.body));
    expect(sent.message).toHaveLength(500);
    expect(sent.stack).toHaveLength(2000);
    expect(String(init.body).length).toBeLessThan(MAX_REPORT_BYTES);
  });

  it("never throws when the send fails", async () => {
    stubFetch(Promise.reject(new Error("offline")));
    expect(() => reportClientError("x", new Error("y"))).not.toThrow();
    await new Promise((done) => setTimeout(done, 0));
  });
});
