import { afterEach, describe, expect, it, vi } from "vitest";
import { logger } from "@/lib/log";
import { recordTrack } from "@/lib/track";
import { POST } from "./route";

vi.mock("@/db/client", () => ({ getDb: () => ({}) }));
vi.mock("@/lib/track", async (original) => ({
  ...(await original<typeof import("@/lib/track")>()),
  recordTrack: vi.fn(),
}));

const EVENT = { visit: "v", version: 1, slide: "s", ms: 1000 };

function post(body: string): Promise<Response> {
  const request = new Request("http://localhost/s/secret-name/track", {
    method: "POST",
    body,
  });
  return POST(request, { params: Promise.resolve({ name: "secret-name" }) });
}

afterEach(() => vi.restoreAllMocks());

describe("POST /s/[name]/track", () => {
  it("drops a bad body without a log", async () => {
    const spy = vi.spyOn(logger("share"), "error");
    expect((await post("{not json")).status).toBe(204);
    expect(spy).not.toHaveBeenCalled();
  });

  it("logs a failed write without the link name", async () => {
    const err = new Error("database is locked");
    vi.mocked(recordTrack).mockImplementation(() => {
      throw err;
    });
    const spy = vi.spyOn(logger("share"), "error");
    expect((await post(JSON.stringify(EVENT))).status).toBe(204);
    expect(spy).toHaveBeenCalledWith({ err }, "Could not record a link view");
  });
});
