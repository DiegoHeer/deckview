import { version } from "../../package.json";
import { dataDir } from "./data-dir";
import { readSmtpEnv } from "./mail/config";

export function startupInfo() {
  return {
    version,
    node: process.version,
    dataDir: dataDir(),
    appUrl: process.env.APP_URL,
    oidcIssuer: process.env.OIDC_ISSUER,
    email: readSmtpEnv() ? "on" : "off",
  };
}
