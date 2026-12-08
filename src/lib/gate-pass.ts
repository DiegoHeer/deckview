import type { Db } from "@/db/client";
import { findLinkByName, isLinkActive, recordVisit } from "@/db/links";
import type { PublicLink } from "@/db/schema";
import { normaliseEmail } from "./email";
import { isGated, signGate } from "./link-gate";
import { recordLinkMiss } from "./link-limit";
import { verifyPassword } from "./link-password";
import { isPasswordLimited, recordPasswordMiss } from "./password-limit";

export type GateInput = { email?: string; password?: string };

// cookie: null when the link has no gate (anymore): show the deck, set nothing.
export type GatePass =
  | { ok: true; cookie: string | null; linkName: string }
  | { ok: false; error: string };

type Client = { ip: string; userAgent: string | null };

class GateRefusal extends Error {}

// Public: anyone with the link may call this, so it trusts nothing but the
// link row. The email is collected, not verified.
export async function passGate(
  db: Db,
  secret: string,
  name: string,
  input: GateInput,
  client: Client,
  now = Date.now(),
): Promise<GatePass> {
  const link = findLinkByName(db, name);
  if (!link) recordLinkMiss(client.ip, now);
  if (!link?.deckId || !isLinkActive(link, now)) {
    return { ok: false, error: "This link is not active" };
  }
  // The owner turned the gates off while the form was open: just show it.
  if (!isGated(link)) return { ok: true, cookie: null, linkName: link.name };

  try {
    const email = checkEmail(link, input.email);
    await checkPassword(link, input.password, client.ip, now);
    recordVisit(db, link.id, email, client.userAgent);
    return { ok: true, cookie: signGate(link, secret), linkName: link.name };
  } catch (e) {
    if (e instanceof GateRefusal) return { ok: false, error: e.message };
    throw e;
  }
}

function checkEmail(link: PublicLink, input: string | undefined) {
  if (!link.requireEmail) return null;
  const email = normaliseEmail(String(input ?? ""));
  if (!email) throw new GateRefusal("Enter a full email address.");
  return email;
}

async function checkPassword(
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
