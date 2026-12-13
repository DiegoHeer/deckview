import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "@/db/test-db";
import { createAuth } from "./auth";
import { authLogger, logSignInFailure } from "./auth-log";
import { logger } from "./log";

const APP = "http://localhost:3000";
const CALLBACK = `${APP}/api/auth/callback/oidc`;

function redirect(location: string): Response {
  return new Response(null, { status: 302, headers: { location } });
}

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

describe("logSignInFailure", () => {
  it("logs the error code of a failed callback", () => {
    const spy = vi.spyOn(logger("auth"), "warn");
    logSignInFailure(
      new Request(`${CALLBACK}?code=secret&state=x`),
      redirect(
        "/not-invited?error=not_invited&error_description=This+email+has+not+been+invited",
      ),
    );
    expect(spy).toHaveBeenCalledWith(
      {
        error: "not_invited",
        description: "This email has not been invited",
        provider: "oidc",
      },
      "Sign-in failed",
    );
  });

  it("stays quiet when the sign-in worked", () => {
    const spy = vi.spyOn(logger("auth"), "warn");
    logSignInFailure(new Request(`${CALLBACK}?code=c&state=s`), redirect("/"));
    expect(spy).not.toHaveBeenCalled();
  });

  it("ignores redirects outside the callback", () => {
    const spy = vi.spyOn(logger("auth"), "warn");
    logSignInFailure(
      new Request(`${APP}/api/auth/sign-in/social`),
      redirect("/x?error=y"),
    );
    expect(spy).not.toHaveBeenCalled();
  });

  it("ignores the POST callback, which forwards to the GET one", () => {
    const spy = vi.spyOn(logger("auth"), "warn");
    logSignInFailure(
      new Request(CALLBACK, { method: "POST" }),
      redirect(`${CALLBACK}?error=access_denied`),
    );
    expect(spy).not.toHaveBeenCalled();
  });

  it("skips a Location that is not a valid URL", () => {
    const spy = vi.spyOn(logger("auth"), "warn");
    expect(() =>
      logSignInFailure(new Request(CALLBACK), redirect("http://[?error=x")),
    ).not.toThrow();
    expect(spy).not.toHaveBeenCalled();
  });

  it("cuts long text from the URL", () => {
    const spy = vi.spyOn(logger("auth"), "warn");
    const long = "x".repeat(500);
    logSignInFailure(
      new Request(CALLBACK),
      redirect(`/not-invited?error=${long}&error_description=${long}`),
    );
    expect(spy).toHaveBeenCalledWith(
      {
        error: "x".repeat(200),
        description: "x".repeat(200),
        provider: "oidc",
      },
      "Sign-in failed",
    );
  });

  it("logs the redirect Better Auth really sends", async () => {
    const auth = createAuth(createTestDb(), {
      appUrl: APP,
      secret: "a-test-secret-that-is-long-enough-1234",
      issuer: "http://idp.invalid",
      clientId: "id",
      clientSecret: "secret",
      scopes: ["openid", "email"],
      providerName: "Test",
      requireVerifiedEmail: false,
    });
    const spy = vi.spyOn(logger("auth"), "warn");
    const request = new Request(`${CALLBACK}?error=access_denied`);
    logSignInFailure(request, await auth.handler(request));
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({ error: "state_not_found", provider: "oidc" }),
      "Sign-in failed",
    );
  });
});
