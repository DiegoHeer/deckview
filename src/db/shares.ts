import { and, asc, eq, isNull, ne, or, sql } from "drizzle-orm";
import type { Db } from "./client";
import { DeckError } from "./decks";
import { deck, deckShare, user } from "./schema";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export const SHARE_ACCESS = ["view", "upload"] as const;
export type ShareAccess = (typeof SHARE_ACCESS)[number];

export type SharePerson = {
  userId: string;
  name: string;
  email: string;
  access: ShareAccess;
};

export type Candidate = Omit<SharePerson, "access">;

const personColumns = { userId: user.id, name: user.name, email: user.email };

const byDisplayName = asc(
  sql`coalesce(nullif(${user.name}, ''), ${user.email}) collate nocase`,
);

export function listShares(db: Db, deckId: string): SharePerson[] {
  return db
    .select({ ...personColumns, access: deckShare.access })
    .from(deckShare)
    .innerJoin(user, eq(user.id, deckShare.userId))
    .where(eq(deckShare.deckId, deckId))
    .orderBy(byDisplayName, asc(sql`${user.email} collate nocase`))
    .all();
}

export function setShare(
  db: Db | Tx,
  deckId: string,
  userId: string,
  access: ShareAccess,
): SharePerson {
  const found = db
    .select({ ownerId: deck.ownerId })
    .from(deck)
    .where(eq(deck.id, deckId))
    .get();
  if (!found) throw new DeckError("not_found");
  if (found.ownerId === userId) throw new DeckError("owner_share");
  const person = db
    .select(personColumns)
    .from(user)
    .where(eq(user.id, userId))
    .get();
  if (!person) throw new DeckError("no_such_user");
  db.insert(deckShare)
    .values({ deckId, userId, access })
    .onConflictDoUpdate({
      target: [deckShare.deckId, deckShare.userId],
      set: { access },
    })
    .run();
  return { ...person, access };
}

export function removeShare(db: Db, deckId: string, userId: string): void {
  db.delete(deckShare)
    .where(and(eq(deckShare.deckId, deckId), eq(deckShare.userId, userId)))
    .run();
}

export function listShareCandidates(db: Db, deckId: string): Candidate[] {
  return db
    .select(personColumns)
    .from(user)
    .innerJoin(deck, eq(deck.id, deckId))
    .leftJoin(
      deckShare,
      and(eq(deckShare.deckId, deckId), eq(deckShare.userId, user.id)),
    )
    .where(
      and(
        isNull(deckShare.userId),
        or(isNull(deck.ownerId), ne(user.id, deck.ownerId)),
      ),
    )
    .orderBy(byDisplayName, asc(sql`${user.email} collate nocase`))
    .all();
}
