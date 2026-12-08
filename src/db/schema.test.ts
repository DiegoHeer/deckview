import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "./client";
import {
  deck,
  deckShare,
  deckVersion,
  publicLink,
  session,
  user,
} from "./schema";
import { createTestDb } from "./test-db";

let db: Db;

beforeEach(() => {
  db = createTestDb();
});

function addUser(id: string) {
  db.insert(user)
    .values({ id, name: id, email: `${id}@example.com`, emailVerified: true })
    .run();
}

function addDeck(id: string, ownerId: string) {
  db.insert(deck).values({ id, ownerId, title: id, kind: "html" }).run();
}

function addVersion(deckId: string, number: number) {
  db.insert(deckVersion)
    .values({
      deckId,
      number,
      kind: "html",
      filePath: `decks/${deckId}/v${number}/original.html`,
      originalName: "deck.html",
      sizeBytes: 10,
      sha256: "abc",
    })
    .run();
}

describe("schema", () => {
  it("rejects a version for an unknown deck", () => {
    expect(() => addVersion("nope", 1)).toThrow(/FOREIGN KEY/);
  });

  it("rejects a duplicate version number", () => {
    addUser("u");
    addDeck("d", "u");
    addVersion("d", 1);
    expect(() => addVersion("d", 1)).toThrow(/UNIQUE/);
  });

  it("keeps link names unique, also when revoked", () => {
    addUser("u");
    addDeck("d1", "u");
    addDeck("d2", "u");
    db.insert(publicLink)
      .values({ deckId: "d1", name: "kve-pitch", revokedAt: new Date() })
      .run();
    expect(() =>
      db.insert(publicLink).values({ deckId: "d2", name: "kve-pitch" }).run(),
    ).toThrow(/UNIQUE/);
  });

  it("orphans the decks of a deleted user", () => {
    addUser("u");
    addUser("other");
    addDeck("mine", "u");
    addDeck("theirs", "other");
    db.insert(deckShare)
      .values({ deckId: "theirs", userId: "u", access: "view" })
      .run();
    db.insert(session)
      .values({ token: "t", userId: "u", expiresAt: new Date() })
      .run();

    db.delete(user).where(eq(user.id, "u")).run();

    expect(
      db.select().from(deck).where(eq(deck.id, "mine")).get()?.ownerId,
    ).toBeNull();
    expect(db.select().from(deckShare).all()).toHaveLength(0);
    expect(db.select().from(session).all()).toHaveLength(0);
  });

  it("removes versions and shares with their deck, but keeps links", () => {
    addUser("u");
    addDeck("d", "u");
    addVersion("d", 1);
    db.insert(deckShare)
      .values({ deckId: "d", userId: "u", access: "upload" })
      .run();
    db.insert(publicLink).values({ deckId: "d", name: "kve-pitch" }).run();

    db.delete(deck).where(eq(deck.id, "d")).run();

    expect(db.select().from(deckVersion).all()).toHaveLength(0);
    expect(db.select().from(deckShare).all()).toHaveLength(0);
    const links = db.select().from(publicLink).all();
    expect(links.map((l) => [l.name, l.deckId])).toEqual([["kve-pitch", null]]);
  });

  it("makes a new user an invited member", () => {
    addUser("u");
    const row = db.select().from(user).where(eq(user.id, "u")).get();
    expect(row?.role).toBe("member");
    expect(row?.status).toBe("invited");
  });
});
