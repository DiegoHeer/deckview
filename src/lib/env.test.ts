import { describe, expect, it } from "vitest";
import { missingAuthEnv, readAuthEnv } from "./env";

const valid = {
  APP_URL: "https://deck.example.com",
  AUTH_SECRET: "x".repeat(32),
  OIDC_ISSUER: "https://auth.example.com",
  OIDC_CLIENT_ID: "deckview",
  OIDC_CLIENT_SECRET: "secret",
};

describe("missingAuthEnv", () => {
  it("lists every required var when none are set", () => {
    expect(missingAuthEnv({})).toEqual([
      "APP_URL",
      "AUTH_SECRET",
      "OIDC_ISSUER",
      "OIDC_CLIENT_ID",
      "OIDC_CLIENT_SECRET",
    ]);
  });

  it("is empty for a valid config", () => {
    expect(missingAuthEnv(valid)).toEqual([]);
  });

  it("rejects a secret shorter than 32 characters", () => {
    expect(missingAuthEnv({ ...valid, AUTH_SECRET: "x".repeat(31) })).toEqual([
      "AUTH_SECRET",
    ]);
  });

  it("rejects an APP_URL that is not a URL", () => {
    expect(missingAuthEnv({ ...valid, APP_URL: "not a url" })).toContain(
      "APP_URL",
    );
  });

  it.each(["APP_URL", "OIDC_ISSUER"])(
    "rejects a %s without http or https",
    (name) => {
      expect(
        missingAuthEnv({ ...valid, [name]: "deck.example.com:443" }),
      ).toEqual([name]);
    },
  );

  it("rejects an OIDC_REQUIRE_VERIFIED_EMAIL other than true or false", () => {
    expect(
      missingAuthEnv({ ...valid, OIDC_REQUIRE_VERIFIED_EMAIL: "yes" }),
    ).toEqual(["OIDC_REQUIRE_VERIFIED_EMAIL"]);
  });

  it("rejects an OIDC_LOGOUT_URL that is not a URL", () => {
    expect(missingAuthEnv({ ...valid, OIDC_LOGOUT_URL: "nope" })).toEqual([
      "OIDC_LOGOUT_URL",
    ]);
  });
});

describe("readAuthEnv", () => {
  it("applies the defaults", () => {
    const env = readAuthEnv(valid);
    expect(env.scopes).toEqual(["openid", "email", "profile"]);
    expect(env.providerName).toBe("SSO");
    expect(env.logoutUrl).toBeUndefined();
    expect(env.appUrl).toBe("https://deck.example.com");
    expect(env.requireVerifiedEmail).toBe(false);
  });

  it.each([
    ["true", true],
    ["false", false],
  ])("reads OIDC_REQUIRE_VERIFIED_EMAIL=%s", (value, expected) => {
    expect(
      readAuthEnv({ ...valid, OIDC_REQUIRE_VERIFIED_EMAIL: value })
        .requireVerifiedEmail,
    ).toBe(expected);
  });

  it("splits OIDC_SCOPES on spaces", () => {
    expect(
      readAuthEnv({ ...valid, OIDC_SCOPES: "openid  email groups" }).scopes,
    ).toEqual(["openid", "email", "groups"]);
  });

  it("treats empty or blank optional vars as unset", () => {
    const env = readAuthEnv({
      ...valid,
      OIDC_SCOPES: "   ",
      OIDC_LOGOUT_URL: "",
      OIDC_PROVIDER_NAME: " ",
    });
    expect(env.scopes).toEqual(["openid", "email", "profile"]);
    expect(env.logoutUrl).toBeUndefined();
    expect(env.providerName).toBe("SSO");
  });

  it("throws and names the missing vars", () => {
    expect(() => readAuthEnv({})).toThrow(/APP_URL/);
  });
});
