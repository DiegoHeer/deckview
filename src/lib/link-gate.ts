import { createHmac, timingSafeEqual } from "node:crypto";

export const GATE_COOKIE = "dv_gate";

// <linkId>.<base64url HMAC of the link id>: proof that this browser passed
// this link's email gate. It holds no email and no expiry of its own.
export function signGate(linkId: string, secret: string): string {
  return `${linkId}.${sign(linkId, secret)}`;
}

export function gatePassed(
  cookie: string | undefined,
  linkId: string,
  secret: string,
): boolean {
  if (!cookie) return false;
  const dot = cookie.lastIndexOf(".");
  if (cookie.slice(0, dot) !== linkId) return false;
  const given = Buffer.from(cookie.slice(dot + 1));
  const expected = Buffer.from(sign(linkId, secret));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function sign(linkId: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`gate:${linkId}`)
    .digest("base64url");
}
