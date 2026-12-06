import { createHmac, timingSafeEqual } from "node:crypto";
import { DECK_TOKEN_TTL_SECONDS } from "./deck-token-ttl";

// <versionId>.<expiry in Unix seconds>.<base64url HMAC>; version ids hold no ".".
export function signDeckToken(
  versionId: string,
  secret: string,
  now = Date.now(),
): string {
  const exp = Math.floor(now / 1000) + DECK_TOKEN_TTL_SECONDS;
  return `${versionId}.${exp}.${sign(`${versionId}.${exp}`, secret)}`;
}

export function verifyDeckToken(
  token: string,
  secret: string,
  now = Date.now(),
): string | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [versionId, exp, sig] = parts;
  if (!versionId || !/^\d+$/.test(exp)) return null;
  const expected = Buffer.from(sign(`${versionId}.${exp}`, secret));
  const given = Buffer.from(sig);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return null;
  }
  return now / 1000 < Number(exp) ? versionId : null;
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}
