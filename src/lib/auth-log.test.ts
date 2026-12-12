import { afterEach, describe, expect, it, vi } from "vitest";
import { authLogger } from "./auth-log";
import { logger } from "./log";

afterEach(() => vi.restoreAllMocks());

describe("authLogger", () => {
  it("passes an error as err and other values as details", () => {
    const spy = vi.spyOn(logger("auth"), "error");
    const err = new Error("db down");
    authLogger.log("error", "Unable to link account", err, { id: 1 });
    expect(spy).toHaveBeenCalledWith(
      { err, details: [{ id: 1 }] },
      "Unable to link account",
    );
  });

  it("logs a bare message with no fields", () => {
    const spy = vi.spyOn(logger("auth"), "warn");
    authLogger.log("warn", "Code not found");
    expect(spy).toHaveBeenCalledWith({}, "Code not found");
  });
});
