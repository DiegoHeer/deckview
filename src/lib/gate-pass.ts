import type { Db } from "@/db/client";
import { findLinkByName, isLinkActive } from "@/db/links";
import type { PublicLink } from "@/db/schema";
import { normaliseEmail } from "./email";
import { type CheckResult, checkCode } from "./link-codes";
import { isGated, signGate } from "./link-gate";
import { recordLinkMiss } from "./link-limit";
import { verifyPassword } from "./link-password";
import { isPasswordLimited, recordPasswordMiss } from "./password-limit";

export type GateInput = { email?: string; password?: string; code?: string };

// cookie: null when the link has no gate (anymore): show the deck, set nothing.
export type GatePass =
  | { ok: true; cookie: string | null; linkName: string }
  | { ok: false; error: string };

type Client = { ip: string; userAgent: string | null };

export type ActiveLink = PublicLink & { deckId: string };

export class GateRefusal extends Error {}

// Public: anyone with the link may call this, so it trusts nothing but the
// link row. With verify on, the email is proven by an emailed code.
export function passGate(
  db: Db,
  secret: string,
  name: string,
  input: GateInput,
  client: Client,
  now = Date.now(),
): Promise<GatePass> {
  return refusing<GatePass>(async () => {
    const link = activeLink(db, name, client.ip, now);
    // The owner turned the gates off while the form was open: just show it.
    if (!isGated(link)) return { ok: true, cookie: null, linkName: link.name };
    const email = checkEmail(link, input.email);
    await checkPassword(link, input.password, client.ip, now);
    checkLinkCode(db, secret, link, email, input.code, now);
    const cookie = signGate(link, secret, email);
    return { ok: true, cookie, linkName: link.name };
  });
}

export async function refusing<T>(
  run: () => Promise<T>,
): Promise<T | { ok: false; error: string }> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof GateRefusal) return { ok: false, error: e.message };
    throw e;
  }
}

export function activeLink(
  db: Db,
  name: string,
  ip: string,
  now: number,
): ActiveLink {
  const link = findLinkByName(db, name);
  if (!link) recordLinkMiss(ip, now);
  if (!link?.deckId || !isLinkActive(link, now)) {
    throw new GateRefusal("This link is not active");
  }
  return { ...link, deckId: link.deckId };
}

export function checkEmail(link: PublicLink, input: string | undefined) {
  if (!link.requireEmail && !link.verifyEmail) return null;
  const email = normaliseEmail(String(input ?? ""));
  if (!email) throw new GateRefusal("Enter a full email address.");
  return email;
}

export async function checkPassword(
  link: PublicLink,
  input: string | undefined,
  ip: string,
  now: number,
) {
  if (link.passwordHash === null) return;
  if (isPasswordLimited(ip, link.id, now)) {
    throw new GateRefusal("Too many tries. Try again in an hour.");
  }
  if (!(await verifyPassword(String(input ?? ""), link.passwordHash))) {
    recordPasswordMiss(ip, link.id, now);
    throw new GateRefusal("Wrong password. Try again.");
  }
}

function checkLinkCode(
  db: Db,
  secret: string,
  link: PublicLink,
  email: string | null,
  input: string | undefined,
  now: number,
) {
  if (!link.verifyEmail) return;
  const code = String(input ?? "").replace(/\D/g, "");
  if (code.length !== 6) throw new GateRefusal("Enter the 6-digit code.");
  const key = { linkId: link.id, email: email ?? "" };
  const result = checkCode(db, secret, key, code, now);
  if (!result.ok) throw new GateRefusal(codeRefusal(result));
}

function codeRefusal(result: Exclude<CheckResult, { ok: true }>): string {
  if (result.reason === "expired" || result.triesLeft === 0) {
    return "This code has expired. Send a new code.";
  }
  const tries = result.triesLeft === 1 ? "try" : "tries";
  return `Wrong code. ${result.triesLeft} ${tries} left.`;
}
