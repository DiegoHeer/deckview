import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { proxy } from "./proxy";

const authVars = [
  "APP_URL",
  "AUTH_SECRET",
  "OIDC_ISSUER",
  "OIDC_CLIENT_ID",
  "OIDC_CLIENT_SECRET",
];

describe("proxy", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("points an unconfigured install to the docs site", async () => {
    for (const name of authVars) vi.stubEnv(name, "");

    const res = proxy(new NextRequest("http://localhost/"));

    expect(res.status).toBe(503);
    expect(await res.text()).toContain(
      "See https://diegoheer.github.io/deckview/.",
    );
  });
});
