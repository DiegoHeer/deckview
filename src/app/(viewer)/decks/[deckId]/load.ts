import { existsSync, readdirSync } from "node:fs";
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
import { type Deck, type DeckVersion, user } from "@/db/schema";
import { dataDir } from "@/lib/data-dir";
import { signDeckToken } from "@/lib/deck-token";
import { type DeckKind, FORMATS, type Show } from "@/lib/formats/registry";

export type ViewerData = {
  deckId: string;
  title: string;
  kind: DeckKind;
  access: DeckAccess;
  ownerName: string | null;
  versions: ViewerVersion[];
  current: number;
  shown: number;
  stage: Stage;
  links: ViewerLinks;
};

// What the viewer may link to: the team viewer or a public link page.
export type ViewerLinks = {
  home: string;
  download: string | null;
  versions: boolean;
  // The owner's name on a public page; null in the team viewer.
  publicBy: string | null;
  // Where the screen asks for a phone remote room.
  remote: string;
};

// src is null for a pptx version from before slides were made. For photos,
// src is the first of the slides, so the thumbnail is made from picture 1.
export type Stage = { show: Show; src: string | null; slides?: string[] };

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
  return buildViewerData(db, secret, deck, access, requested, now, (shown) => ({
    home: `/decks/${deckId}`,
    download: `/api/decks/${deckId}/versions/${shown}/download`,
    versions: true,
    publicBy: null,
    remote: "/api/remote/rooms",
  }));
}

export function buildViewerData(
  db: Db,
  secret: string,
  deck: Deck,
  access: DeckAccess,
  requested: string | undefined,
  now: number | undefined,
  links: (shown: number) => ViewerLinks,
): ViewerData {
  const deckId = deck.id;
  const versions = listViewerVersions(db, deckId);
  const current = versions[0].number;
  const shown = versions.some((v) => String(v.number) === requested)
    ? Number(requested)
    : current;
  const version = listVersions(db, deckId).find((v) => v.number === shown);

  return {
    deckId,
    title: deck.title,
    kind: deck.kind,
    access,
    ownerName: ownerName(db, deck.ownerId),
    versions,
    current,
    shown,
    stage: version
      ? deckStage(version, secret, now)
      : { show: "site", src: null },
    links: links(shown),
  };
}

export function deckStage(
  version: DeckVersion,
  secret: string,
  now?: number,
): Stage {
  const show = FORMATS[version.kind].show;
  const base = `/d/${signDeckToken(version.id, secret, now)}/`;
  if (show === "images") {
    const slides = slideFiles(version.filePath).map(
      (f) => `${base}slides/${f}`,
    );
    return { show, src: slides[0] ?? null, slides };
  }
  if (show === "pdf" && !hasPdf(version.filePath)) return { show, src: null };
  const file = show === "site" ? "index.html" : "deck.pdf";
  return { show, src: `${base}${file}` };
}

function slideFiles(filePath: string): string[] {
  const dir = join(dataDir(), dirname(filePath), "slides");
  return existsSync(dir) ? readdirSync(dir).sort() : [];
}

function hasPdf(filePath: string): boolean {
  return existsSync(join(dataDir(), dirname(filePath), "render", "deck.pdf"));
}

export function ownerName(db: Db, ownerId: string | null): string | null {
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
