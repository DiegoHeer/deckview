import { createHmac, timingSafeEqual } from "node:crypto";
import type { PublicLink } from "@/db/schema";

export const GATE_COOKIE = "dv_gate";

export type GateLink = Pick<PublicLink, "id" | "requireEmail" | "passwordHash">;

export function isGated(link: GateLink): boolean {
  return link.requireEmail || link.passwordHash !== null;
}

// <linkId>.<base64url HMAC>: proof that this browser passed this link's
// gates as they are now. A new password or a switched email gate changes
// the HMAC, so the old cookie stops working. It holds no email and no expiry.
export function signGate(link: GateLink, secret: string): string {
  return `${link.id}.${sign(link, secret)}`;
}

export function gatePassed(
  cookie: string | undefined,
  link: GateLink,
  secret: string,
): boolean {
  if (!cookie) return false;
  const dot = cookie.lastIndexOf(".");
  if (cookie.slice(0, dot) !== link.id) return false;
  const given = Buffer.from(cookie.slice(dot + 1));
  const expected = Buffer.from(sign(link, secret));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function sign(link: GateLink, secret: string): string {
  const email = link.requireEmail ? 1 : 0;
  return createHmac("sha256", secret)
    .update(`gate:${link.id}:${email}:${link.passwordHash ?? ""}`)
    .digest("base64url");
}
