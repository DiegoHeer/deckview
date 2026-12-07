import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "./client";
import { createDeck, DeckError } from "./decks";
import { user } from "./schema";
import {
  listShareCandidates,
  listShares,
  removeShare,
  setShare,
} from "./shares";
import { createTestDb } from "./test-db";

let db: Db;
let deckId: string;

function addUser(id: string, name = id) {
  db.insert(user)
    .values({ id, name, email: `${id}@example.com` })
    .run();
}

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    if (e instanceof DeckError) return e.code;
    throw e;
  }
  return undefined;
}

beforeEach(() => {
  db = createTestDb();
  addUser("owner", "Olga");
  addUser("b", "Bea");
  addUser("c", "Cas");
  deckId = createDeck(db, {
    ownerId: "owner",
    title: "Pitch",
    kind: "html",
    version: {
      originalName: "pitch.html",
      kind: "html",
      sizeBytes: 1,
      sha256: "x",
    },
  }).deck.id;
});

describe("setShare", () => {
  it("adds a share and changes its access in place", () => {
    setShare(db, deckId, "b", "view");
    expect(listShares(db, deckId)).toEqual([
      { userId: "b", name: "Bea", email: "b@example.com", access: "view" },
    ]);

    const changed = setShare(db, deckId, "b", "upload");

    expect(changed.access).toBe("upload");
    expect(listShares(db, deckId)).toEqual([
      { userId: "b", name: "Bea", email: "b@example.com", access: "upload" },
    ]);
  });

  it("refuses the owner", () => {
    expect(codeOf(() => setShare(db, deckId, "owner", "view"))).toBe(
      "owner_share",
    );
    expect(listShares(db, deckId)).toEqual([]);
  });

  it("refuses a user that does not exist", () => {
    expect(codeOf(() => setShare(db, deckId, "ghost", "view"))).toBe(
      "no_such_user",
    );
  });

  it("refuses a deck that does not exist", () => {
    expect(codeOf(() => setShare(db, "nope", "b", "view"))).toBe("not_found");
  });
});

describe("listShares", () => {
  it("orders by name, then email, ignoring case", () => {
    addUser("d", "");
    db.update(user)
      .set({ email: "aaron@example.com" })
      .where(eq(user.id, "d"))
      .run();
    setShare(db, deckId, "c", "view");
    setShare(db, deckId, "b", "view");
    setShare(db, deckId, "d", "view");

    expect(listShares(db, deckId).map((s) => s.userId)).toEqual([
      "d",
      "b",
      "c",
    ]);
  });

  it("drops a share when its user is removed", () => {
    setShare(db, deckId, "b", "view");

    db.delete(user).where(eq(user.id, "b")).run();

    expect(listShares(db, deckId)).toEqual([]);
  });
});

describe("removeShare", () => {
  it("removes the share and is quiet when there is none", () => {
    setShare(db, deckId, "b", "view");

    removeShare(db, deckId, "b");

    expect(listShares(db, deckId)).toEqual([]);
    expect(() => removeShare(db, deckId, "b")).not.toThrow();
  });
});

describe("listShareCandidates", () => {
  it("lists everyone but the owner and people already shared", () => {
    setShare(db, deckId, "b", "view");

    expect(listShareCandidates(db, deckId)).toEqual([
      { userId: "c", name: "Cas", email: "c@example.com" },
    ]);
  });
});
