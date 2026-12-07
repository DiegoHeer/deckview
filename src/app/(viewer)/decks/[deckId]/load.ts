import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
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
import { dataDir } from "@/lib/data-dir";
import { signDeckToken } from "@/lib/deck-token";
import type { DeckKind } from "@/lib/formats/registry";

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
  pdf: string | null;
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
  const isPptx = version?.filePath.endsWith(".pptx");
  const link = (file: string) =>
    version ? `/d/${signDeckToken(version.id, secret, now)}/${file}` : null;

  return {
    deckId,
    title: deck.title,
    kind: deck.kind,
    access,
    ownerName: ownerName(db, deck.ownerId),
    versions,
    current,
    shown,
    src: isPptx ? null : link("index.html"),
    pdf:
      isPptx && version && hasPdf(version.filePath) ? link("deck.pdf") : null,
  };
}

function hasPdf(filePath: string): boolean {
  return existsSync(join(dataDir(), dirname(filePath), "render", "deck.pdf"));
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
