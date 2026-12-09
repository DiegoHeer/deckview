import { createHmac, timingSafeEqual } from "node:crypto";
import type { PublicLink } from "@/db/schema";

export const GATE_COOKIE = "dv_gate";

export type GateLink = Pick<
  PublicLink,
  "id" | "requireEmail" | "verifyEmail" | "passwordHash"
>;

export function isGated(link: GateLink): boolean {
  return link.requireEmail || link.verifyEmail || link.passwordHash !== null;
}

// <linkId>[.<base64url email>].<base64url HMAC>: proof that this browser
// passed this link's gates as they are now. A new password, a switched
// email gate or a switched verify flag changes the HMAC, so the old cookie
// stops working. The email is
// signed too, so return visits can trust it. No expiry.
export function signGate(
  link: GateLink,
  secret: string,
  email: string | null,
): string {
  const mac = sign(link, secret, email);
  if (email === null) return `${link.id}.${mac}`;
  return `${link.id}.${Buffer.from(email).toString("base64url")}.${mac}`;
}

// null = the gate was not passed. Cookies from before the email was added
// have two parts and give { email: null }.
export function readGate(
  cookie: string | undefined,
  link: GateLink,
  secret: string,
): { email: string | null } | null {
  const parts = cookie?.split(".") ?? [];
  if (parts.length < 2 || parts.length > 3 || parts[0] !== link.id) {
    return null;
  }
  const email =
    parts.length === 3 ? Buffer.from(parts[1], "base64url").toString() : null;
  const given = Buffer.from(parts[parts.length - 1]);
  const expected = Buffer.from(sign(link, secret, email));
  const valid =
    given.length === expected.length && timingSafeEqual(given, expected);
  return valid ? { email } : null;
}

// Changes whenever the link's gates change. A remote room opened through the
// gate keeps this, so a new password or email gate ends the room.
export function gateStamp(link: GateLink): string {
  const { requireEmail, verifyEmail, passwordHash } = link;
  return JSON.stringify([requireEmail, verifyEmail, passwordHash]);
}

export function gatePassed(
  cookie: string | undefined,
  link: GateLink,
  secret: string,
): boolean {
  return readGate(cookie, link, secret) !== null;
}

function sign(link: GateLink, secret: string, email: string | null): string {
  return createHmac("sha256", secret)
    .update(
      link.verifyEmail ? verifiedInput(link, email) : plainInput(link, email),
    )
    .digest("base64url");
}

// Kept as it was, so plain (unverified) cookies stay valid. Verified cookies
// signed before the JSON input stopped working: those visitors verify again.
function plainInput(link: GateLink, email: string | null): string {
  const emailGate = link.requireEmail ? 1 : 0;
  const base = `gate:${link.id}:${emailGate}:${link.passwordHash ?? ""}`;
  return email === null ? base : `${base}:${email}`;
}

// JSON, so no crafted email can turn a plain input into a verified one.
function verifiedInput(link: GateLink, email: string | null): string {
  const { id, requireEmail, passwordHash } = link;
  return JSON.stringify(["gate", id, requireEmail, true, passwordHash, email]);
}
