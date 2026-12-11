import { describe, expect, it } from "vitest";
import { isPublicPath } from "./route-access";

describe("isPublicPath", () => {
  it.each([
    "/api/health",
    "/api/auth/callback/oidc",
    "/s/graceful-camel",
    "/d/tok/index.html",
    "/onboarding",
    "/sign-in",
    "/not-invited",
    "/_next/static/x.js",
    "/favicon.ico",
    "/icon.svg",
    "/apple-icon.png",
    "/manifest.webmanifest",
    "/opengraph-image",
    "/api/remote/abc/screen",
    "/api/remote/abc/slide",
    "/api/remote/abc/code",
    "/api/remote/abc/end",
    "/s/name/remote",
    "/api/remote/abc/phone",
    "/api/remote/abc/nav",
    "/api/remote/claim",
    "/remote/abc",
  ])("lets %s through without a session", (path) => {
    expect(isPublicPath(path)).toBe(true);
  });

  it.each([
    "/",
    "/users",
    "/settings",
    "/settings/users",
    "/onboarding/invite",
    "/s",
    "/sign-in-x",
    "/api/decks",
    "/api/remote/rooms",
    "/api/remote/abc/screen/x",
    "/api/remote/claim/x",
    "/remotes",
  ])("needs a session for %s", (path) => {
    expect(isPublicPath(path)).toBe(false);
  });
});
