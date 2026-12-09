import type { CommentsAccess } from "@/app/(viewer)/decks/[deckId]/load";
import type { Db } from "@/db/client";
import { listVersions } from "@/db/decks";
import { findLinkByName, isLinkActive } from "@/db/links";
import type { PublicLink } from "@/db/schema";
import { findOpenVisit } from "@/db/visits";
import { readGate } from "@/lib/link-gate";
import { isVisitorId } from "@/lib/visit-cookies";
import { writerColour } from "./colours";
import { REGATE_ERROR } from "./regate";
import type { GuestActor } from "./rules";
import {
  applyCommentChange,
  COMMENT_ERRORS,
  type CommentChange,
  type CommentsResult,
  commentsView,
} from "./service";

export type GuestCookies = { gate?: string; visitor?: string; visit?: string };

type Refusal = "inactive" | "off" | "regate" | "no_cookie";

type Guest = {
  ok: true;
  actor: GuestActor;
  deckId: string;
  versions: "current" | "all";
  visitId: string | null;
};

export type GuestContext = Guest | { ok: false; reason: Refusal };

export const GUEST_ERRORS: Record<Refusal, string> = {
  inactive: "This link is not active.",
  off: "Comments are off for this link.",
  regate: REGATE_ERROR,
  no_cookie: "Comments need cookies.",
};

const GONE: CommentsResult = { ok: false, error: COMMENT_ERRORS.not_found };

function commentsOn(link: PublicLink): boolean {
  return link.requireEmail && link.allowComments;
}

// Public: the identity comes only from the link row and the cookies, read
// again on every call, so a revoked link or a switched-off option bites at
// once.
export function guestContext(
  db: Db,
  secret: string,
  name: string,
  cookies: GuestCookies,
  now = Date.now(),
): GuestContext {
  const link = findLinkByName(db, name);
  if (!link?.deckId || !isLinkActive(link, now)) return refuse("inactive");
  if (!commentsOn(link)) return refuse("off");
  const email = readGate(cookies.gate, link, secret)?.email;
  if (!email) return refuse("regate");
  if (!isVisitorId(cookies.visitor)) return refuse("no_cookie");
  const visit = cookies.visit
    ? findOpenVisit(db, cookies.visit, link.id, now)
    : undefined;
  return {
    ok: true,
    actor: {
      kind: "guest",
      email,
      verified: link.verifyEmail,
      visitorId: cookies.visitor,
      linkId: link.id,
    },
    deckId: link.deckId,
    versions: link.allowOldVersions ? "all" : "current",
    visitId: visit?.id ?? null,
  };
}

function refuse(reason: Refusal): GuestContext {
  return { ok: false, reason };
}

// Not checked here: dv_vid. The page renders before /visit sets it, so the
// comment actions refuse with "Comments need cookies." instead.
export function guestAccess(
  link: PublicLink,
  gate: { email: string | null } | null,
): CommentsAccess | null {
  if (!commentsOn(link)) return null;
  if (!gate?.email) return { mode: "regate", link: link.name };
  return {
    mode: "guest",
    link: link.name,
    email: gate.email,
    verified: link.verifyEmail,
    colour: writerColour({ email: gate.email }),
  };
}

function mayOpen(db: Db, guest: Guest, version: number): boolean {
  if (guest.versions === "all") return true;
  return listVersions(db, guest.deckId)[0]?.number === version;
}

const viewOptions = (guest: Guest) => ({
  olderAsText: guest.versions === "current",
});

export function loadGuestComments(
  db: Db,
  secret: string,
  name: string,
  cookies: GuestCookies,
  version: number,
  now = Date.now(),
): CommentsResult {
  const guest = guestContext(db, secret, name, cookies, now);
  if (!guest.ok) return { ok: false, error: GUEST_ERRORS[guest.reason] };
  if (!mayOpen(db, guest, version)) return GONE;
  const { actor, deckId } = guest;
  const view = commentsView(db, actor, deckId, version, viewOptions(guest));
  return view ? { ok: true, view } : GONE;
}

export function changeGuestComment(
  db: Db,
  secret: string,
  name: string,
  cookies: GuestCookies,
  version: number,
  change: CommentChange,
  now = Date.now(),
): CommentsResult {
  const guest = guestContext(db, secret, name, cookies, now);
  if (!guest.ok) return { ok: false, error: GUEST_ERRORS[guest.reason] };
  if (!mayOpen(db, guest, version)) return GONE;
  const extra = { visitId: guest.visitId, ...viewOptions(guest) };
  return applyCommentChange(
    db,
    guest.actor,
    guest.deckId,
    version,
    change,
    extra,
    new Date(now),
  );
}
