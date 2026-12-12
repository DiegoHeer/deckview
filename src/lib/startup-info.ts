import { version } from "../../package.json";
import { dataDir } from "./data-dir";
import { readSmtpEnv } from "./mail/config";

export function startupInfo() {
  return {
    version,
    node: process.version,
    dataDir: dataDir(),
    appUrl: withoutCredentials(process.env.APP_URL),
    oidcIssuer: withoutCredentials(process.env.OIDC_ISSUER),
    email: readSmtpEnv() ? "on" : "off",
  };
}

function withoutCredentials(value: string | undefined): string | undefined {
  if (!value) return undefined;
  if (!URL.canParse(value)) return "(not a valid URL)";
  const url = new URL(value);
  url.username = "";
  url.password = "";
  return url.href;
}
