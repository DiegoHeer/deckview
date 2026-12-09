import { join } from "node:path";
import { and, desc, eq, inArray, isNull, max, sql } from "drizzle-orm";
import { deckVersionDir } from "@/lib/data-dir";
import {
  DECK_KINDS,
  type DeckKind,
  originalFileName,
} from "@/lib/formats/registry";
import { MAX_TITLE } from "@/lib/upload/title";
import type { Db } from "./client";
import {
  type Deck,
  type DeckVersion,
  deck,
  deckShare,
  deckVersion,
  linkVisit,
  publicLink,
  user,
} from "./schema";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type NewVersion = {
  originalName: string;
  kind: DeckKind;
  sizeBytes: number;
  sha256: string;
  note?: string;
};

// Moves the version's files into place; a throw rolls the row back.
export type CommitFiles = (versionDir: string) => void;

type VersionFields = Pick<
  DeckVersion,
  "kind" | "filePath" | "originalName" | "sizeBytes" | "sha256"
> & { note?: string; restoredFrom?: string; thumbStamp?: number | null };

export type DeckAccess = "owner" | "upload" | "view";

export type WorkspaceDeck = {
  id: string;
  title: string;
  kind: DeckKind;
  updatedAt: Date;
  version: number;
  access: DeckAccess;
  ownerName: string | null;
  shareCount: number;
  isPublic: boolean;
  thumbStamp: number | null;
  openComments: number;
  newViews: number;
};

export type ViewerVersion = {
  number: number;
  note: string | null;
  sizeBytes: number;
  createdAt: Date;
  uploaderName: string | null;
};

export type OrphanDeck = {
  id: string;
  title: string;
  kind: DeckKind;
  updatedAt: Date;
  version: number;
};

export type DeckErrorCode =
  | "not_found"
  | "forbidden"
  | "invalid_title"
  | "not_orphaned"
  | "no_such_user"
  | "owner_share"
  | "not_owner";

export class DeckError extends Error {
  readonly code: DeckErrorCode;

  constructor(code: DeckErrorCode) {
    super(code);
    this.name = "DeckError";
    this.code = code;
  }
}

export function createDeck(
  db: Db,
  input: {
    ownerId: string;
    title: string;
    kind: DeckKind;
    version: NewVersion;
  },
  commitFiles?: CommitFiles,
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
    commitFiles?.(deckVersionDir(created.id, version.number));
    return { deck: created, version };
  });
}

export function addVersion(
  db: Db,
  deckId: string,
  uploadedBy: string,
  version: NewVersion,
  commitFiles?: CommitFiles,
): DeckVersion {
  return db.transaction((tx) => {
    const added = insertNextVersion(tx, deckId, uploadedBy, (n) =>
      fromUpload(deckId, n, version),
    );
    commitFiles?.(deckVersionDir(deckId, added.number));
    return added;
  });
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
      kind: source.kind,
      filePath: source.filePath,
      originalName: source.originalName,
      sizeBytes: source.sizeBytes,
      sha256: source.sha256,
      thumbStamp: source.thumbStamp,
      note: `Restored from v${source.number}`,
      restoredFrom: source.id,
    }));
  });
}

type ThumbOwner = Pick<DeckVersion, "deckId" | "filePath">;

// A restored version shares its source's folder, so every row with that folder gets the stamp.
export function setThumbStamp(
  db: Db,
  { deckId, filePath }: ThumbOwner,
  stamp: number | null,
): void {
  db.update(deckVersion)
    .set({ thumbStamp: stamp })
    .where(
      and(eq(deckVersion.deckId, deckId), eq(deckVersion.filePath, filePath)),
    )
    .run();
}

// Only the newest version: the list shows no other, and a restored one heals on its next 409.
export function listUnstampedCurrentVersions(db: Db): ThumbOwner[] {
  return db
    .select({ deckId: deckVersion.deckId, filePath: deckVersion.filePath })
    .from(deckVersion)
    .where(
      and(
        isNull(deckVersion.thumbStamp),
        eq(
          deckVersion.number,
          sql`(select max(v.number) from deck_version v where v.deck_id = "deck_version"."deck_id")`,
        ),
      ),
    )
    .all();
}

export function getDeck(db: Db, deckId: string): Deck | undefined {
  return db.select().from(deck).where(eq(deck.id, deckId)).get();
}

export function getVersion(db: Db, versionId: string): DeckVersion | undefined {
  return db
    .select()
    .from(deckVersion)
    .where(eq(deckVersion.id, versionId))
    .get();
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

export function listViewerVersions(db: Db, deckId: string): ViewerVersion[] {
  return db
    .select({
      number: deckVersion.number,
      note: deckVersion.note,
      sizeBytes: deckVersion.sizeBytes,
      createdAt: deckVersion.createdAt,
      uploaderName: sql<
        string | null
      >`coalesce(nullif(${user.name}, ''), ${user.email})`,
    })
    .from(deckVersion)
    .leftJoin(user, eq(user.id, deckVersion.uploadedBy))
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

// Spelled out: in a query without a join Drizzle drops the table names, and
// "id" would then mean deck_version.id inside the subquery.
const latestNumber = sql<number>`(select max(v.number) from deck_version v where v.deck_id = "deck"."id")`;
const latestThumbStamp = sql<
  number | null
>`(select v.thumb_stamp from deck_version v where v.deck_id = "deck"."id" order by v.number desc limit 1)`;
// Open threads on the latest version, as the comments panel lists them: a deleted
// first note still counts while a live reply hangs under it.
const openComments = sql<number>`(select count(*) from comment c where c.deck_id = "deck"."id" and c.version_id = (select v.id from deck_version v where v.deck_id = "deck"."id" order by v.number desc limit 1) and c.parent_id is null and c.resolved_at is null and (c.deleted_at is null or exists (select 1 from comment r where r.parent_id = c.id and r.deleted_at is null)))`;
const shareTotal = sql<number>`(select count(*) from deck_share s where s.deck_id = "deck"."id")`;
const hasActiveLink =
  sql<boolean>`exists (select 1 from public_link l where l.deck_id = "deck"."id" and l.revoked_at is null and (l.expires_at is null or l.expires_at > (unixepoch('subsec') * 1000)))`.mapWith(
    Boolean,
  );

// Customer visits since this user last opened the deck's Analytics page.
// Only owner and upload access count: keep in step with canSeeAnalytics.
const newViewsFor = (userId: string) =>
  sql<number>`(select count(*) from link_visit lv where lv.deck_id = "deck"."id" and lv.team = 0 and lv.created_at > coalesce((select a.seen_at from analytics_seen a where a.user_id = ${userId} and a.deck_id = "deck"."id"), -1))`;

const workspaceFields = {
  id: deck.id,
  title: deck.title,
  kind: deck.kind,
  updatedAt: deck.updatedAt,
  version: latestNumber,
  thumbStamp: latestThumbStamp,
  openComments,
  shareCount: shareTotal,
  isPublic: hasActiveLink,
  ownerName: sql<
    string | null
  >`coalesce(nullif(${user.name}, ''), ${user.email})`,
};

export function listWorkspace(
  db: Db,
  userId: string,
): { mine: WorkspaceDeck[]; sharedWithMe: WorkspaceDeck[] } {
  const mine = db
    .select({
      ...workspaceFields,
      access: sql<DeckAccess>`'owner'`,
      newViews: newViewsFor(userId),
    })
    .from(deck)
    .leftJoin(user, eq(user.id, deck.ownerId))
    .where(eq(deck.ownerId, userId))
    .orderBy(desc(deck.updatedAt))
    .all();
  const sharedWithMe = db
    .select({
      ...workspaceFields,
      access: deckShare.access,
      newViews: sql<number>`case when ${deckShare.access} = 'upload' then ${newViewsFor(userId)} else 0 end`,
    })
    .from(deckShare)
    .innerJoin(deck, eq(deck.id, deckShare.deckId))
    .leftJoin(user, eq(user.id, deck.ownerId))
    .where(eq(deckShare.userId, userId))
    .orderBy(desc(deck.updatedAt))
    .all();
  return { mine, sharedWithMe };
}

export function normaliseTitle(title: string): string {
  const trimmed = title.trim();
  if (!trimmed || trimmed.length > MAX_TITLE) {
    throw new DeckError("invalid_title");
  }
  return trimmed;
}

export function renameDeck(db: Db, deckId: string, title: string): void {
  const result = db
    .update(deck)
    .set({ title: normaliseTitle(title) })
    .where(eq(deck.id, deckId))
    .run();
  if (result.changes === 0) throw new DeckError("not_found");
}

export function deleteDeck(db: Db, deckId: string): void {
  db.transaction((tx) => {
    const links = tx
      .select({ id: publicLink.id })
      .from(publicLink)
      .where(eq(publicLink.deckId, deckId));
    tx.delete(linkVisit).where(inArray(linkVisit.linkId, links)).run();
    tx.update(publicLink)
      .set({ revokedAt: new Date() })
      .where(and(eq(publicLink.deckId, deckId), isNull(publicLink.revokedAt)))
      .run();
    const result = tx.delete(deck).where(eq(deck.id, deckId)).run();
    if (result.changes === 0) throw new DeckError("not_found");
  });
}

export function listOrphanedDecks(db: Db): OrphanDeck[] {
  return db
    .select({
      id: deck.id,
      title: deck.title,
      kind: deck.kind,
      updatedAt: deck.updatedAt,
      version: latestNumber,
    })
    .from(deck)
    .where(isNull(deck.ownerId))
    .orderBy(desc(deck.updatedAt))
    .all();
}

export function reassignDeck(db: Db, deckId: string, newOwnerId: string): void {
  db.transaction((tx) => {
    const found = tx.select().from(deck).where(eq(deck.id, deckId)).get();
    if (!found) throw new DeckError("not_found");
    if (found.ownerId) throw new DeckError("not_orphaned");
    const heir = tx.select().from(user).where(eq(user.id, newOwnerId)).get();
    if (!heir) throw new DeckError("no_such_user");
    tx.update(deck)
      .set({ ownerId: newOwnerId })
      .where(eq(deck.id, deckId))
      .run();
    tx.delete(deckShare)
      .where(
        and(eq(deckShare.deckId, deckId), eq(deckShare.userId, newOwnerId)),
      )
      .run();
  });
}

function fromUpload(
  deckId: string,
  number: number,
  version: NewVersion,
): VersionFields {
  // The kind ends up in a file path, so only the known kinds may pass.
  if (!DECK_KINDS.includes(version.kind)) {
    throw new Error("unsupported file type");
  }
  return {
    kind: version.kind,
    filePath: join(
      deckVersionDir(deckId, number),
      originalFileName(version.kind),
    ),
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
  // The deck shows as the kind of its newest version (html and zip mix).
  tx.update(deck)
    .set({ updatedAt: new Date(), kind: version.kind })
    .where(eq(deck.id, deckId))
    .run();
  return version;
}
