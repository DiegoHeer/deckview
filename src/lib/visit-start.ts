import type { Db } from "@/db/client";
import { findLinkByName, isLinkActive } from "@/db/links";
import { findOpenVisit, startVisit } from "@/db/visits";
import { isGated, readGate } from "./link-gate";

type VisitCookies = { gate?: string; visitor?: string; visit?: string };

export type VisitStart =
  | { ok: false }
  | {
      ok: true;
      visitId: string;
      visitorId: string;
      linkName: string;
      created: boolean;
      notify: { linkId: string; viewerEmail: string | null } | null;
    };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Public: the viewer calls this when a public link opens. It trusts only the
// link row and the signed gate cookie.
export function beginVisit(
  db: Db,
  secret: string,
  name: string,
  cookies: VisitCookies,
  userAgent: string | null,
  now = Date.now(),
): VisitStart {
  const link = findLinkByName(db, name);
  if (!link?.deckId || !isLinkActive(link, now)) return { ok: false };
  const gate = readGate(cookies.gate, link, secret);
  if (isGated(link) && !gate) return { ok: false };

  const visitorId =
    cookies.visitor && UUID.test(cookies.visitor)
      ? cookies.visitor
      : crypto.randomUUID();
  const base = { ok: true as const, visitorId, linkName: link.name };
  const email = gate?.email ?? null;
  const emailVerified = link.verifyEmail && email !== null;
  const open = cookies.visit && findOpenVisit(db, cookies.visit, link.id, now);
  // Someone else passed the gate in this browser, or the verify gate changed:
  // that is a new visit.
  if (open && open.email === email && open.emailVerified === emailVerified) {
    return { ...base, visitId: open.id, created: false, notify: null };
  }

  const visit = startVisit(
    db,
    {
      linkId: link.id,
      deckId: link.deckId,
      email,
      emailVerified,
      visitorId,
      userAgent,
    },
    new Date(now),
  );
  const notify =
    visit.firstForVisitor && !visit.team
      ? { linkId: link.id, viewerEmail: email }
      : null;
  return { ...base, visitId: visit.visitId, created: true, notify };
}
