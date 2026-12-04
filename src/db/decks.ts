import { join } from "node:path";
import { and, desc, eq, max } from "drizzle-orm";
import { deckVersionDir } from "@/lib/data-dir";
import type { Db } from "./client";
import {
  type Deck,
  type DeckVersion,
  deck,
  deckShare,
  deckVersion,
} from "./schema";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type NewVersion = {
  originalName: string;
  ext: Deck["kind"];
  sizeBytes: number;
  sha256: string;
  note?: string;
};

type VersionFields = Pick<
  DeckVersion,
  "filePath" | "originalName" | "sizeBytes" | "sha256"
> & { note?: string; restoredFrom?: string };

export type DeckAccess = "owner" | "upload" | "view";

export type SharedDeck = Deck & { access: "view" | "upload" };

export function createDeck(
  db: Db,
  input: {
    ownerId: string;
    title: string;
    kind: Deck["kind"];
    version: NewVersion;
  },
): { deck: Deck; version: DeckVersion } {
  return db.transaction((tx) => {
    const created = tx
      .insert(deck)
      .values({ ownerId: input.ownerId, title: input.title, kind: input.kind })
      .returning()
      .get();
    const version = insertNextVersion(tx, created.id, input.ownerId, (n) =>
      fromUpload(created.id, n, input.version),
    );
    return { deck: created, version };
  });
}

export function addVersion(
  db: Db,
  deckId: string,
  uploadedBy: string,
  version: NewVersion,
): DeckVersion {
  return db.transaction((tx) =>
    insertNextVersion(tx, deckId, uploadedBy, (n) =>
      fromUpload(deckId, n, version),
    ),
  );
}

export function restoreVersion(
  db: Db,
  deckId: string,
  number: number,
  userId: string,
): DeckVersion {
  return db.transaction((tx) => {
    const source = tx
      .select()
      .from(deckVersion)
      .where(
        and(eq(deckVersion.deckId, deckId), eq(deckVersion.number, number)),
      )
      .get();
    if (!source) throw new Error("version not found");
    return insertNextVersion(tx, deckId, userId, () => ({
      filePath: source.filePath,
      originalName: source.originalName,
      sizeBytes: source.sizeBytes,
      sha256: source.sha256,
      restoredFrom: source.id,
    }));
  });
}

export function currentVersion(
  db: Db,
  deckId: string,
): DeckVersion | undefined {
  return db
    .select()
    .from(deckVersion)
    .where(eq(deckVersion.deckId, deckId))
    .orderBy(desc(deckVersion.number))
    .limit(1)
    .get();
}

export function listVersions(db: Db, deckId: string): DeckVersion[] {
  return db
    .select()
    .from(deckVersion)
    .where(eq(deckVersion.deckId, deckId))
    .orderBy(desc(deckVersion.number))
    .all();
}

export function deckAccess(
  db: Db,
  deckId: string,
  userId: string,
): DeckAccess | null {
  const row = db
    .select({ ownerId: deck.ownerId, access: deckShare.access })
    .from(deck)
    .leftJoin(
      deckShare,
      and(eq(deckShare.deckId, deck.id), eq(deckShare.userId, userId)),
    )
    .where(eq(deck.id, deckId))
    .get();
  if (!row) return null;
  if (row.ownerId === userId) return "owner";
  return row.access;
}

export function listWorkspace(
  db: Db,
  userId: string,
): { mine: Deck[]; sharedWithMe: SharedDeck[] } {
  const mine = db
    .select()
    .from(deck)
    .where(eq(deck.ownerId, userId))
    .orderBy(desc(deck.updatedAt))
    .all();
  const sharedWithMe = db
    .select({ deck, access: deckShare.access })
    .from(deckShare)
    .innerJoin(deck, eq(deck.id, deckShare.deckId))
    .where(eq(deckShare.userId, userId))
    .orderBy(desc(deck.updatedAt))
    .all()
    .map((row) => ({ ...row.deck, access: row.access }));
  return { mine, sharedWithMe };
}

function fromUpload(
  deckId: string,
  number: number,
  version: NewVersion,
): VersionFields {
  // ext ends up in a file path, so only the known kinds may pass.
  if (!deck.kind.enumValues.includes(version.ext)) {
    throw new Error("unsupported file type");
  }
  return {
    filePath: join(deckVersionDir(deckId, number), `original.${version.ext}`),
    originalName: version.originalName,
    sizeBytes: version.sizeBytes,
    sha256: version.sha256,
    note: version.note,
  };
}

function nextNumber(tx: Tx, deckId: string): number {
  const row = tx
    .select({ highest: max(deckVersion.number) })
    .from(deckVersion)
    .where(eq(deckVersion.deckId, deckId))
    .get();
  return (row?.highest ?? 0) + 1;
}

function insertNextVersion(
  tx: Tx,
  deckId: string,
  uploadedBy: string,
  fieldsFor: (number: number) => VersionFields,
): DeckVersion {
  const number = nextNumber(tx, deckId);
  const version = tx
    .insert(deckVersion)
    .values({ deckId, number, uploadedBy, ...fieldsFor(number) })
    .returning()
    .get();
  tx.update(deck)
    .set({ updatedAt: new Date() })
    .where(eq(deck.id, deckId))
    .run();
  return version;
}
