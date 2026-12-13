import { z } from "zod";
import { storedAuthSecret } from "./auth-secret";

export type AuthEnv = {
  appUrl: string;
  secret: string;
  issuer: string;
  clientId: string;
  clientSecret: string;
  scopes: string[];
  logoutUrl?: string;
  providerName: string;
  requireVerifiedEmail: boolean;
};

export type EnvVars = Record<string, string | undefined>;

export const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    schema.optional(),
  );

const httpUrl = () => z.url({ protocol: /^https?$/ });

const schema = z.object({
  APP_URL: httpUrl(),
  AUTH_SECRET: optional(z.string().min(32)),
  OIDC_ISSUER: httpUrl(),
  OIDC_CLIENT_ID: z.string().min(1),
  OIDC_CLIENT_SECRET: z.string().min(1),
  OIDC_SCOPES: optional(z.string()),
  OIDC_LOGOUT_URL: optional(httpUrl()),
  OIDC_PROVIDER_NAME: optional(z.string()),
  OIDC_REQUIRE_VERIFIED_EMAIL: optional(z.enum(["true", "false"])),
});

const varOrder = Object.keys(schema.shape);

function parse(env: EnvVars) {
  return schema.safeParse(env);
}

export function missingAuthEnv(env: EnvVars = process.env): string[] {
  const result = parse(env);
  if (result.success) return [];
  const names = new Set(result.error.issues.map((i) => String(i.path[0])));
  return varOrder.filter((name) => names.has(name));
}

export function readAuthEnv(
  env: EnvVars = process.env,
  fallbackSecret: () => string = storedAuthSecret,
): AuthEnv {
  const result = parse(env);
  if (!result.success) {
    throw new Error(
      `DeckView is not configured. Missing or invalid: ${missingAuthEnv(env).join(", ")}`,
    );
  }
  const e = result.data;
  return {
    appUrl: e.APP_URL.replace(/\/$/, ""),
    secret: e.AUTH_SECRET ?? fallbackSecret(),
    issuer: e.OIDC_ISSUER.replace(/\/$/, ""),
    clientId: e.OIDC_CLIENT_ID,
    clientSecret: e.OIDC_CLIENT_SECRET,
    scopes: (e.OIDC_SCOPES ?? "openid email profile")
      .split(/\s+/)
      .filter(Boolean),
    logoutUrl: e.OIDC_LOGOUT_URL,
    providerName: e.OIDC_PROVIDER_NAME || "SSO",
    requireVerifiedEmail: e.OIDC_REQUIRE_VERIFIED_EMAIL === "true",
  };
}
