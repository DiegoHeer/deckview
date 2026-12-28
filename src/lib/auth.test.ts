import { makeSignature } from "better-auth/crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { user } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { createAuth, OIDC_PROVIDER_ID } from "./auth";
import type { AuthEnv } from "./env";

const APP = "https://deck.example.com";
const ISSUER = "https://id.example.com";
const END_SESSION = `${ISSUER}/api/oidc/end-session`;

const env: AuthEnv = {
  appUrl: APP,
  secret: "a-test-secret-that-is-long-enough-1234",
  issuer: ISSUER,
  clientId: "deckview",
  clientSecret: "secret",
  scopes: ["openid", "email"],
  providerName: "Test",
  requireVerifiedEmail: false,
};

function serveDiscovery(extra: Record<string, string> = {}) {
  const discovery = {
    issuer: ISSUER,
    authorization_endpoint: `${ISSUER}/authorize`,
    token_endpoint: `${ISSUER}/token`,
    userinfo_endpoint: `${ISSUER}/userinfo`,
    ...extra,
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json(discovery)),
  );
}

async function signOutWithIdToken(idToken: string) {
  const db = createTestDb();
  const auth = createAuth(db, env);
  const ctx = await auth.$context;
  const ada = db
    .insert(user)
    .values({ name: "Ada", email: "ada@example.com", status: "active" })
    .returning()
    .get();
  await ctx.internalAdapter.createAccount({
    userId: ada.id,
    providerId: OIDC_PROVIDER_ID,
    accountId: "ada-sub",
    idToken,
  });
  const { token } = await ctx.internalAdapter.createSession(ada.id);
  const cookie = `${ctx.authCookies.sessionToken.name}=${token}.${await makeSignature(token, env.secret)}`;
  return auth.api.signOut({
    headers: new Headers({ cookie, origin: APP }),
    body: { disableRedirect: true },
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("sign-out", () => {
  it("ends the provider session with the ID token and returns to sign-in", async () => {
    serveDiscovery({ end_session_endpoint: END_SESSION });
    const { url } = await signOutWithIdToken("the-id-token");
    const logout = new URL(url ?? "");
    expect(logout.origin + logout.pathname).toBe(END_SESSION);
    expect(Object.fromEntries(logout.searchParams)).toEqual({
      id_token_hint: "the-id-token",
      post_logout_redirect_uri: `${APP}/sign-in`,
      client_id: "deckview",
    });
  });

  it("returns no logout URL when the provider has no end-session endpoint", async () => {
    serveDiscovery();
    const res = await signOutWithIdToken("the-id-token");
    expect(res).toMatchObject({ success: true, url: undefined });
  });
});
