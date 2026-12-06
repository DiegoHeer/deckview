import { eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  type DeckAccess,
  deckAccess,
  getDeck,
  listVersions,
  listViewerVersions,
  type ViewerVersion,
} from "@/db/decks";
import { user } from "@/db/schema";
import { signDeckToken } from "@/lib/deck-token";
import type { DeckKind } from "@/lib/upload/file-kind";

export type ViewerData = {
  deckId: string;
  title: string;
  kind: DeckKind;
  access: DeckAccess;
  ownerName: string | null;
  versions: ViewerVersion[];
  current: number;
  shown: number;
  src: string | null;
};

export function loadViewer(
  db: Db,
  secret: string,
  deckId: string,
  userId: string,
  requested: string | undefined,
  now?: number,
): ViewerData | null {
  const access = deckAccess(db, deckId, userId);
  const deck = access ? getDeck(db, deckId) : undefined;
  if (!access || !deck) return null;

  const versions = listViewerVersions(db, deckId);
  const current = versions[0].number;
  const shown = versions.some((v) => String(v.number) === requested)
    ? Number(requested)
    : current;
  const version = listVersions(db, deckId).find((v) => v.number === shown);
  const isSite = version && !version.filePath.endsWith(".pptx");

  return {
    deckId,
    title: deck.title,
    kind: deck.kind,
    access,
    ownerName: ownerName(db, deck.ownerId),
    versions,
    current,
    shown,
    src: isSite
      ? `/d/${signDeckToken(version.id, secret, now)}/index.html`
      : null,
  };
}

function ownerName(db: Db, ownerId: string | null): string | null {
  if (!ownerId) return null;
  const row = db
    .select({
      name: sql<string>`coalesce(nullif(${user.name}, ''), ${user.email})`,
    })
    .from(user)
    .where(eq(user.id, ownerId))
    .get();
  return row?.name ?? null;
}
