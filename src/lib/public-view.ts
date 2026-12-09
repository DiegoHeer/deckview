import {
  buildViewerData,
  ownerName,
  type ViewerData,
} from "@/app/(viewer)/decks/[deckId]/load";
import type { Db } from "@/db/client";
import { getDeck } from "@/db/decks";
import { findLinkByName, isLinkActive } from "@/db/links";
import { guestAccess } from "./comments/guest";
import { isGated, readGate } from "./link-gate";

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
    gate: string | undefined;
    requested: string | undefined;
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
  const requested = link.allowOldVersions ? opts.requested : undefined;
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
  const comments = guestAccess(link, gate);
  return { kind: "view", linkId: link.id, gated, data: { ...data, comments } };
}
