import { afterEach, describe, expect, it, vi } from "vitest";
import { logger } from "./log";
import { logRequestError } from "./request-error";

const request = {
  method: "GET",
  path: "/api/auth/callback/oidc?code=secret&state=x",
  headers: { cookie: "session=abc" },
};
const context = {
  routerKind: "App Router",
  routePath: "/api/auth/[...all]",
  routeType: "route",
  revalidateReason: undefined,
} as const;

afterEach(() => vi.restoreAllMocks());

describe("logRequestError", () => {
  it("logs the error with its digest and route", () => {
    const error = Object.assign(new Error("boom"), { digest: "1234567" });
    const spy = vi.spyOn(logger("request"), "error");
    logRequestError(error, request, context);
    expect(spy).toHaveBeenCalledWith(
      {
        err: error,
        digest: "1234567",
        method: "GET",
        route: "/api/auth/[...all]",
        routeType: "route",
      },
      "Request failed",
    );
  });

  it("logs the route pattern, not the deck token in the path", () => {
    const spy = vi.spyOn(logger("request"), "error");
    logRequestError(
      new Error("boom"),
      { ...request, path: "/d/tok3n-secret/index.html" },
      { ...context, routePath: "/d/[token]/[...path]" },
    );
    const logged = JSON.stringify(spy.mock.calls[0]);
    expect(logged).toContain("/d/[token]/[...path]");
    expect(logged).not.toContain("tok3n-secret");
  });

  it("leaves out the headers and the query string", () => {
    const spy = vi.spyOn(logger("request"), "error");
    logRequestError(new Error("boom"), request, context);
    const logged = JSON.stringify(spy.mock.calls[0]);
    expect(logged).not.toContain("session=abc");
    expect(logged).not.toContain("code=secret");
  });

  it("logs a thrown value that is not an error", () => {
    const spy = vi.spyOn(logger("request"), "error");
    logRequestError("plain text", request, context);
    expect(spy.mock.calls[0][0]).toMatchObject({
      err: "plain text",
      digest: undefined,
    });
  });
});
