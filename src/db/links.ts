import { and, desc, eq, isNull } from "drizzle-orm";
import { generateLinkName } from "@/lib/link-name";
import type { Db } from "./client";
import { type PublicLink, publicLink } from "./schema";

export type LinkOptions = {
  requireEmail: boolean;
  verifyEmail: boolean;
  allowComments: boolean;
  allowDownload: boolean;
  allowOldVersions: boolean;
  expiresAt: Date | null;
};

export type LinkErrorCode = "name_taken" | "not_found";

export class LinkError extends Error {
  readonly code: LinkErrorCode;

  constructor(code: LinkErrorCode) {
    super(code);
    this.name = "LinkError";
    this.code = code;
  }
}

export function isLinkActive(link: PublicLink, now = Date.now()): boolean {
  if (link.revokedAt) return false;
  return link.expiresAt === null || link.expiresAt.getTime() > now;
}

// Expired links still count: the owner can give them a new date.
export function deckLink(db: Db, deckId: string): PublicLink | undefined {
  return db
    .select()
    .from(publicLink)
    .where(and(eq(publicLink.deckId, deckId), isNull(publicLink.revokedAt)))
    .orderBy(desc(publicLink.createdAt))
    .get();
}

export function findLinkById(db: Db, id: string): PublicLink | undefined {
  return db.select().from(publicLink).where(eq(publicLink.id, id)).get();
}

export function findLinkByName(db: Db, name: string): PublicLink | undefined {
  return db.select().from(publicLink).where(eq(publicLink.name, name)).get();
}

export function isLinkNameTaken(db: Db, name: string): boolean {
  return findLinkByName(db, name) !== undefined;
}

const CREATE_TRIES = 3;

export function createLink(
  db: Db,
  deckId: string,
  generate = () => generateLinkName((n) => isLinkNameTaken(db, n)),
): PublicLink {
  for (let i = 1; ; i++) {
    try {
      return db
        .insert(publicLink)
        .values({ deckId, name: generate() })
        .returning()
        .get();
    } catch (e) {
      // Another request took the same name between the check and the insert.
      if (!isUniqueViolation(e) || i === CREATE_TRIES) throw e;
    }
  }
}

export function renameLink(db: Db, linkId: string, name: string): void {
  try {
    updateLink(db, linkId, { name });
  } catch (e) {
    if (isUniqueViolation(e)) throw new LinkError("name_taken");
    throw e;
  }
}

export function setLinkOptions(
  db: Db,
  linkId: string,
  options: Partial<LinkOptions>,
): void {
  updateLink(db, linkId, options);
}

export function setLinkPassword(
  db: Db,
  linkId: string,
  hash: string | null,
  now = new Date(),
): void {
  updateLink(db, linkId, {
    passwordHash: hash,
    passwordSetAt: hash ? now : null,
  });
}

export function revokeLink(db: Db, linkId: string, now = new Date()): void {
  updateLink(db, linkId, { revokedAt: now });
}

function updateLink(
  db: Db,
  linkId: string,
  values: Partial<typeof publicLink.$inferInsert>,
): void {
  const { changes } = db
    .update(publicLink)
    .set(values)
    .where(eq(publicLink.id, linkId))
    .run();
  if (changes === 0) throw new LinkError("not_found");
}

function isUniqueViolation(e: unknown): boolean {
  return (
    e instanceof Error && "code" in e && e.code === "SQLITE_CONSTRAINT_UNIQUE"
  );
}
