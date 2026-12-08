"use server";

import { cookies, headers } from "next/headers";
import { getDb } from "@/db/client";
import { findLinkByName, isLinkActive, recordVisit } from "@/db/links";
import { normaliseEmail } from "@/lib/email";
import { readAuthEnv } from "@/lib/env";
import { GATE_COOKIE, signGate } from "@/lib/link-gate";
import { clientIp, recordLinkMiss } from "@/lib/link-limit";

const THIRTY_DAYS_S = 30 * 24 * 3600;

export type GateResult = { ok: true } | { ok: false; error: string };

// Public: anyone with the link may call this, so it trusts nothing but the
// link row. The email is collected, not verified.
export async function passGateAction(
  name: string,
  email: string,
): Promise<GateResult> {
  const address = normaliseEmail(String(email));
  if (!address) return { ok: false, error: "Enter a full email address." };

  const db = getDb();
  const requestHeaders = await headers();
  const link = findLinkByName(db, String(name));
  if (!link) recordLinkMiss(clientIp(requestHeaders));
  if (!link?.deckId || !isLinkActive(link)) {
    return { ok: false, error: "This link is not active" };
  }
  // The owner turned the gate off while the form was open: just show it.
  if (!link.requireEmail) return { ok: true };

  recordVisit(db, link.id, address, requestHeaders.get("user-agent"));
  const { secret, appUrl } = readAuthEnv();
  (await cookies()).set(GATE_COOKIE, signGate(link.id, secret), {
    httpOnly: true,
    sameSite: "lax",
    secure: appUrl.startsWith("https:"),
    path: `/s/${link.name}`,
    maxAge: THIRTY_DAYS_S,
  });
  return { ok: true };
}
