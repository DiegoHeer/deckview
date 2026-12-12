import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  REPORTS_PER_MINUTE,
  resetReportLimits,
} from "@/lib/client-errors/receive";
import { logger } from "@/lib/log";
import { getSessionUser } from "@/lib/session";
import { POST } from "./route";

vi.mock("@/lib/session", () => ({ getSessionUser: vi.fn() }));

const REPORT = { source: "pdf-slide", message: "boom", stack: "Error: boom" };

function post(body: unknown): Promise<Response> {
  return POST(
    new Request("http://localhost/api/client-errors", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  resetReportLimits();
  vi.mocked(getSessionUser).mockResolvedValue({ id: "u1" } as never);
});
afterEach(() => vi.restoreAllMocks());

describe("POST /api/client-errors", () => {
  it("logs a report with the user", async () => {
    const spy = vi.spyOn(logger("browser"), "warn");
    expect((await post(REPORT)).status).toBe(204);
    expect(spy).toHaveBeenCalledWith(
      { ...REPORT, userId: "u1" },
      "Browser error",
    );
  });

  it("cuts a long message and stack", async () => {
    const spy = vi.spyOn(logger("browser"), "warn");
    await post({
      ...REPORT,
      message: "m".repeat(900),
      stack: "s".repeat(3000),
    });
    const [fields] = spy.mock.calls[0] as [{ message: string; stack: string }];
    expect(fields.message).toHaveLength(500);
    expect(fields.stack).toHaveLength(2000);
  });

  it("drops a report without a session", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    const spy = vi.spyOn(logger("browser"), "warn");
    expect((await post(REPORT)).status).toBe(204);
    expect(spy).not.toHaveBeenCalled();
  });

  it("drops a bad body", async () => {
    const spy = vi.spyOn(logger("browser"), "warn");
    await post("{not json");
    await post({ ...REPORT, source: "Not Valid!" });
    await post({ message: "no source" });
    expect(spy).not.toHaveBeenCalled();
  });

  it("drops a body over the size limit", async () => {
    const spy = vi.spyOn(logger("browser"), "warn");
    await post({ ...REPORT, stack: "s".repeat(9000) });
    expect(spy).not.toHaveBeenCalled();
  });

  it("stops logging a user over the limit", async () => {
    const spy = vi.spyOn(logger("browser"), "warn");
    for (let i = 0; i < REPORTS_PER_MINUTE + 5; i++) await post(REPORT);
    expect(spy).toHaveBeenCalledTimes(REPORTS_PER_MINUTE);
  });
});
