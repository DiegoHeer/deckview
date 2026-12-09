import {
  buildViewerData,
  type CommentsAccess,
  ownerName,
  type ViewerData,
} from "@/app/(viewer)/decks/[deckId]/load";
import type { Db } from "@/db/client";
import { findThread } from "@/db/comments";
import { getDeck, listVersions, type ViewerVersion } from "@/db/decks";
import { findLinkByName, isLinkActive } from "@/db/links";
import type { PublicLink } from "@/db/schema";
import { guestAccess } from "./comments/guest";
import type { GuestActor } from "./comments/rules";
import { isGated, readGate } from "./link-gate";
import { isVisitorId } from "./visit-cookies";

export type GateAsk = { email: boolean; password: boolean; verify: boolean };

export type PublicPage =
  | { kind: "missing" }
  | { kind: "inactive"; reason: "revoked" | "expired" }
  | {
      kind: "gate";
      title: string;
      ownerName: string | null;
      ask: GateAsk;
    }
  | { kind: "view"; linkId: string; gated: boolean; data: ViewerData };

export function loadPublicView(
  db: Db,
  secret: string,
  name: string,
  opts: {
    gate?: string;
    requested?: string;
    comment?: string;
    visitor?: string;
    now?: number;
  },
): PublicPage {
  const link = findLinkByName(db, name);
  if (!link) return { kind: "missing" };
  const deck = link.deckId ? getDeck(db, link.deckId) : undefined;
  if (!deck || !isLinkActive(link, opts.now)) {
    return { kind: "inactive", reason: link.revokedAt ? "revoked" : "expired" };
  }

  const owner = ownerName(db, deck.ownerId);
  const gated = isGated(link);
  const gate = readGate(opts.gate, link, secret);
  if (gated && !gate) {
    const ask = {
      email: link.requireEmail || link.verifyEmail,
      password: link.passwordHash !== null,
      verify: link.verifyEmail,
    };
    return { kind: "gate", title: deck.title, ownerName: owner, ask };
  }

  const home = `/s/${link.name}`;
  const comments = guestAccess(link, gate);
  const thread = guestThread(db, link, deck.id, comments, opts);
  const asked = thread ? String(thread.versionNumber) : opts.requested;
  const requested = link.allowOldVersions || thread ? asked : undefined;
  const data = buildViewerData(
    db,
    secret,
    deck,
    "view",
    requested,
    opts.now,
    (shown) => ({
      home,
      download: link.allowDownload ? `${home}/download?v=${shown}` : null,
      versions: link.allowOldVersions,
      publicBy: owner ?? "the owner",
      remote: `${home}/remote`,
    }),
  );
  const openComment = thread ? (opts.comment ?? null) : null;
  const versions = publicVersions(
    data.versions,
    data.shown,
    link.allowOldVersions,
  );
  return {
    kind: "view",
    linkId: link.id,
    gated,
    data: { ...data, versions, comments, openComment },
  };
}

// The client gets every field it is sent, menu or not: only the versions the
// link opens, and never a team member's name, email or note.
function publicVersions(
  versions: ViewerVersion[],
  shown: number,
  allowOld: boolean,
): ViewerVersion[] {
  return versions
    .filter((v) => allowOld || v.number === shown)
    .map((v) => ({ ...v, note: null, uploaderName: null }));
}

// Only a thread this guest can see, on a version the link lets them open.
function guestThread(
  db: Db,
  link: PublicLink,
  deckId: string,
  comments: CommentsAccess | null,
  opts: { comment?: string; visitor?: string },
): { versionNumber: number } | null {
  if (!opts.comment || comments?.mode !== "guest") return null;
  // A verified guest is matched by email alone, so a new device needs no cookie.
  const visitorId = isVisitorId(opts.visitor)
    ? opts.visitor
    : link.verifyEmail
      ? ""
      : null;
  if (visitorId === null) return null;
  const actor: GuestActor = {
    kind: "guest",
    email: comments.email,
    verified: comments.verified,
    visitorId,
    linkId: link.id,
  };
  const thread = findThread(db, actor, deckId, opts.comment);
  if (!thread) return null;
  const current = listVersions(db, deckId)[0]?.number;
  const allowed = link.allowOldVersions || thread.versionNumber === current;
  return allowed ? thread : null;
}
