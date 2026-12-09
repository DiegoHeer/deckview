import type { Db } from "@/db/client";
import { currentVersion, deckAccess } from "@/db/decks";
import { findLinkById, isLinkActive } from "@/db/links";
import { gateStamp } from "@/lib/link-gate";
import type { RoomGrant } from "./hub";

// revoked: the link or share that opened the room is gone, so end the room.
// hidden: the room may stay, but not get this version's speaker notes.
export type NotesAccess = "allowed" | "hidden" | "revoked";

export function notesAccess(
  db: Db,
  deckId: string,
  grant: RoomGrant,
  version: number,
  now = Date.now(),
): NotesAccess {
  if ("userId" in grant) {
    return deckAccess(db, deckId, grant.userId) ? "allowed" : "revoked";
  }
  const link = findLinkById(db, grant.linkId);
  if (link?.deckId !== deckId || !isLinkActive(link, now)) return "revoked";
  if (gateStamp(link) !== grant.gate) return "revoked";
  const current = currentVersion(db, deckId)?.number;
  return link.allowOldVersions || version === current ? "allowed" : "hidden";
}
