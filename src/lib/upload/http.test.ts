import { afterEach, describe, expect, it, vi } from "vitest";
import { logger } from "@/lib/log";
import { handleUpload } from "./http";

vi.mock("@/lib/session", () => ({
  getSessionUser: async () => ({ id: "owner" }),
}));
vi.mock("@/db/client", () => ({ getDb: () => ({}) }));

function multipart(body: string, length?: number): Request {
  const headers = new Headers({
    "content-type": "multipart/form-data; boundary=x",
  });
  if (length !== undefined) headers.set("content-length", String(length));
  return new Request("http://localhost/api/decks", {
    method: "POST",
    headers,
    body,
  });
}

afterEach(() => vi.restoreAllMocks());

describe("handleUpload", () => {
  it("refuses a declared body over the limit before reading it", async () => {
    const res = await handleUpload(multipart("", 30_000_000));
    expect(res.status).toBe(413);
  });

  it("treats an unreadable body without a length as too large", async () => {
    // A chunked body over the proxy limit arrives cut off and cannot be read.
    const res = await handleUpload(multipart("--x\r\ncut off"));
    expect(res.status).toBe(413);
    expect((await res.json()).error).toBe("too_large");
  });

  it("answers bad_request for a broken body with a length", async () => {
    const res = await handleUpload(multipart("--x\r\ncut off", 12));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("bad_request");
  });

  it("logs a rejection with its code and who sent it", async () => {
    const spy = vi.spyOn(logger("upload"), "info");
    await handleUpload(multipart("--x\r\ncut off", 12), "deck-1");
    expect(spy).toHaveBeenCalledWith(
      {
        code: "bad_request",
        reason: undefined,
        userId: "owner",
        deckId: "deck-1",
      },
      "Upload rejected",
    );
  });
});
