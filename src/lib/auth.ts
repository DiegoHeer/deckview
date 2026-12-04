import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { betterAuth } from "better-auth/minimal";
import { genericOAuth } from "better-auth/plugins";
import { type Db, getDb } from "@/db/client";
import { account, session, user, verification } from "@/db/schema";
import {
  activateInvited,
  firstUserFields,
  isUserTableEmpty,
} from "./auth-gate";
import { type AuthEnv, readAuthEnv } from "./env";

export const OIDC_PROVIDER_ID = "oidc";

export function createAuth(db: Db, env: AuthEnv) {
  return betterAuth({
    baseURL: env.appUrl,
    secret: env.secret,
    database: drizzleAdapter(db, {
      provider: "sqlite",
      schema: { user, session, account, verification },
    }),
    advanced: { database: { generateId: "uuid" } },
    rateLimit: {
      // The default (3 per 10 s) guards password forms. Starting SSO checks no
      // secret, and a team behind one office IP shares this bucket.
      customRules: { "/sign-in/social": { window: 60, max: 30 } },
    },
    user: {
      additionalFields: {
        role: {
          type: ["admin", "member"],
          required: false,
          defaultValue: "member",
          input: false,
        },
        status: {
          type: ["invited", "active"],
          required: false,
          defaultValue: "invited",
          input: false,
        },
        invitedBy: { type: "string", required: false, input: false },
      },
      // Only the very first user may be created by a login; everyone else must be invited.
      validateUserInfo: async ({ source }) =>
        source.action === "create-user" && !isUserTableEmpty(db)
          ? {
              error: "not_invited",
              errorDescription: "This email has not been invited",
            }
          : undefined,
    },
    account: {
      accountLinking: { enabled: true, trustedProviders: [OIDC_PROVIDER_ID] },
    },
    databaseHooks: {
      user: { create: { before: async () => ({ data: firstUserFields() }) } },
      session: {
        create: {
          before: async (s) => {
            activateInvited(db, s.userId);
          },
        },
      },
    },
    plugins: [
      genericOAuth({
        config: [
          {
            providerId: OIDC_PROVIDER_ID,
            discoveryUrl: `${env.issuer}/.well-known/openid-configuration`,
            clientId: env.clientId,
            clientSecret: env.clientSecret,
            scopes: env.scopes,
            overrideUserInfo: true,
            // Authelia has no end-session endpoint; logout goes to OIDC_LOGOUT_URL instead.
            disableProviderLogout: true,
          },
        ],
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
export type SessionUser = Auth["$Infer"]["Session"]["user"];

let instance: Auth | undefined;

export function getAuth(): Auth {
  instance ??= createAuth(getDb(), readAuthEnv());
  return instance;
}
