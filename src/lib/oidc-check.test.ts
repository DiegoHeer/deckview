import { describe, expect, it, vi } from "vitest";
import {
  cachedIssuerCheck,
  checkIssuer,
  type IssuerCheck,
  issuerMismatch,
  issuerProblemText,
} from "./oidc-check";

const ISSUER = "https://auth.example.com";

function answering(response: Response): typeof fetch {
  return vi.fn(async () => response) as unknown as typeof fetch;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("checkIssuer", () => {
  it("is ok and returns the discovered issuer", async () => {
    const fetchFn = answering(json({ issuer: `${ISSUER}/` }));
    expect(await checkIssuer(ISSUER, fetchFn)).toEqual({
      ok: true,
      issuer: `${ISSUER}/`,
    });
    expect(fetchFn).toHaveBeenCalledWith(
      `${ISSUER}/.well-known/openid-configuration`,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("reports unreachable with the error code", async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError("fetch failed", { cause: { code: "ENOTFOUND" } });
    }) as unknown as typeof fetch;
    expect(await checkIssuer(ISSUER, fetchFn)).toEqual({
      ok: false,
      reason: "unreachable",
      detail: "ENOTFOUND",
    });
  });

  it("times out after the given ms", async () => {
    const fetchFn = ((_url: string, init: RequestInit) =>
      new Promise((_, reject) => {
        init.signal?.addEventListener("abort", () =>
          reject(init.signal?.reason),
        );
      })) as unknown as typeof fetch;
    const result = await checkIssuer(ISSUER, fetchFn, 20);
    expect(result).toMatchObject({ ok: false, reason: "unreachable" });
  });

  it("reports bad-status", async () => {
    expect(
      await checkIssuer(ISSUER, answering(new Response("", { status: 404 }))),
    ).toEqual({ ok: false, reason: "bad-status", detail: "HTTP 404" });
  });

  it("reports not-json", async () => {
    expect(
      await checkIssuer(ISSUER, answering(new Response("<html></html>"))),
    ).toEqual({
      ok: false,
      reason: "not-json",
      detail: "the answer is not JSON",
    });
  });
});

describe("cachedIssuerCheck", () => {
  it("caches the result for 60 s", async () => {
    let now = 1_000_000;
    const fetchFn = vi.fn(async () =>
      json({ issuer: ISSUER }),
    ) as unknown as typeof fetch;
    const check = () =>
      cachedIssuerCheck("https://cache.example.com", () => now, fetchFn);
    await check();
    now += 59_000;
    await check();
    expect(fetchFn).toHaveBeenCalledTimes(1);
    now += 2_000;
    await check();
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
});

describe("issuerMismatch", () => {
  it("ignores a trailing slash", () => {
    expect(issuerMismatch("https://a/x", "https://a/x/")).toBe(false);
    expect(issuerMismatch("https://a/x", "https://b/x")).toBe(true);
  });

  it("is false when the document has no issuer", () => {
    expect(issuerMismatch("https://a/x", "")).toBe(false);
  });
});

describe("issuerProblemText", () => {
  it("is null when the check is ok", () => {
    expect(issuerProblemText(ISSUER, { ok: true, issuer: ISSUER })).toBeNull();
  });

  it("says the provider cannot be reached, with the detail", () => {
    const check: IssuerCheck = {
      ok: false,
      reason: "unreachable",
      detail: "ENOTFOUND",
    };
    expect(issuerProblemText(ISSUER, check)).toBe(
      "DeckView cannot reach https://auth.example.com from inside its container: ENOTFOUND.",
    );
  });

  it.each([
    ["bad-status", "HTTP 404"],
    ["not-json", "the answer is not JSON"],
  ] as const)("says the provider answered wrong for %s", (reason, detail) => {
    expect(issuerProblemText(ISSUER, { ok: false, reason, detail })).toBe(
      `https://auth.example.com answered, but not with an OpenID configuration (${detail}). Check OIDC_ISSUER.`,
    );
  });
});
