import { afterEach, describe, expect, it, vi } from "vitest";
import { version } from "../../package.json";
import { startupInfo } from "./startup-info";

afterEach(() => vi.unstubAllEnvs());

describe("startupInfo", () => {
  it("names the version and the main settings", () => {
    vi.stubEnv("DATA_DIR", "/srv/deckview");
    vi.stubEnv("APP_URL", "https://decks.example.com");
    vi.stubEnv("OIDC_ISSUER", "https://id.example.com/application/o/deckview");
    vi.stubEnv("SMTP_HOST", "");
    expect(startupInfo()).toEqual({
      version,
      node: process.version,
      dataDir: "/srv/deckview",
      appUrl: "https://decks.example.com/",
      oidcIssuer: "https://id.example.com/application/o/deckview",
      email: "off",
    });
  });

  it("drops a user name and password from the URLs", () => {
    vi.stubEnv("APP_URL", "https://admin:hunter2@decks.example.com");
    vi.stubEnv("OIDC_ISSUER", "https://bot:s3cret@id.example.com/o");
    const info = startupInfo();
    expect(info.appUrl).toBe("https://decks.example.com/");
    expect(info.oidcIssuer).toBe("https://id.example.com/o");
  });

  it("leaves out a URL that does not parse", () => {
    vi.stubEnv("APP_URL", "not a url with p4ss");
    expect(startupInfo().appUrl).toBe("(not a valid URL)");
  });

  it("says email is on when SMTP is set", () => {
    vi.stubEnv("SMTP_HOST", "smtp.example.com");
    vi.stubEnv("SMTP_FROM", "decks@example.com");
    expect(startupInfo().email).toBe("on");
  });

  it("holds no secrets", () => {
    vi.stubEnv("AUTH_SECRET", "a".repeat(32));
    vi.stubEnv("OIDC_CLIENT_SECRET", "client-secret");
    const text = JSON.stringify(startupInfo());
    expect(text).not.toContain("a".repeat(32));
    expect(text).not.toContain("client-secret");
  });
});
