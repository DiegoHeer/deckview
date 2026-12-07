import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { createDeck } from "@/db/decks";
import { user } from "@/db/schema";
import { listShares, setShare } from "@/db/shares";
import { createTestDb } from "@/db/test-db";
import { type ShareActor, shareChange, shareView } from "./share-change";

let db: Db;
let deckId: string;

const owner: ShareActor = { id: "owner", role: "member" };
const admin: ShareActor = { id: "owner", role: "admin" };

function addUser(id: string, name = id) {
  db.insert(user)
    .values({ id, name, email: `${id}@example.com` })
    .run();
}

function userCount() {
  return db.select().from(user).all().length;
}

beforeEach(() => {
  db = createTestDb();
  addUser("owner", "Olga");
  addUser("viewer", "Vic");
  addUser("uploader", "Uma");
  addUser("stranger", "");
  addUser("b", "Bea");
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
  setShare(db, deckId, "viewer", "view");
  setShare(db, deckId, "uploader", "upload");
});

describe("shareChange by the owner", () => {
  it("shares with a person and names them", () => {
    expect(
      shareChange(db, owner, deckId, {
        kind: "set",
        userId: "b",
        access: "view",
      }),
    ).toEqual({ ok: true, message: "Shared with Bea" });
  });

  it("names a person without a name by email", () => {
    expect(
      shareChange(db, owner, deckId, {
        kind: "set",
        userId: "stranger",
        access: "view",
      }),
    ).toEqual({ ok: true, message: "Shared with stranger@example.com" });
  });

  it("says the access changed for an existing share", () => {
    expect(
      shareChange(db, owner, deckId, {
        kind: "set",
        userId: "viewer",
        access: "upload",
      }),
    ).toEqual({ ok: true, message: "Access changed" });
  });

  it("removes a share", () => {
    expect(
      shareChange(db, owner, deckId, { kind: "remove", userId: "viewer" }),
    ).toEqual({ ok: true, message: "Access removed" });
    expect(listShares(db, deckId).map((s) => s.userId)).toEqual(["uploader"]);
  });

  it("explains a refused share", () => {
    expect(
      shareChange(db, owner, deckId, {
        kind: "set",
        userId: "owner",
        access: "view",
      }),
    ).toEqual({ ok: false, error: "You own this deck already." });
  });
});

describe("shareChange with a forged access", () => {
  it("refuses an access that is not view or upload", () => {
    const forged = "admin" as "view";
    for (const change of [
      { kind: "set", userId: "b", access: forged },
      { kind: "invite", email: "new@example.com", access: forged },
    ] as const) {
      expect(shareChange(db, admin, deckId, change)).toEqual({
        ok: false,
        error: "Choose Can view or Can upload versions.",
      });
    }
    expect(listShares(db, deckId).map((s) => s.userId)).toEqual([
      "uploader",
      "viewer",
    ]);
  });
});

describe("shareChange by someone else", () => {
  it.each([
    ["viewer", "Only the owner can share this deck."],
    ["uploader", "Only the owner can share this deck."],
    ["stranger", "This deck is gone, or you cannot change it."],
  ])("refuses %s and changes nothing", (id, error) => {
    const before = listShares(db, deckId);
    const actor: ShareActor = { id, role: "member" };

    for (const change of [
      { kind: "set", userId: "b", access: "view" },
      { kind: "remove", userId: "viewer" },
      { kind: "invite", email: "new@example.com", access: "view" },
    ] as const) {
      expect(shareChange(db, actor, deckId, change)).toEqual({
        ok: false,
        error,
      });
    }
    expect(listShares(db, deckId)).toEqual(before);
  });
});

describe("shareChange invite", () => {
  it("lets an admin owner invite and share", () => {
    expect(
      shareChange(db, admin, deckId, {
        kind: "invite",
        email: "New@Example.com",
        access: "view",
      }),
    ).toEqual({ ok: true, message: "Shared with new@example.com" });
  });

  it("refuses a member and adds no user", () => {
    const before = userCount();

    expect(
      shareChange(db, owner, deckId, {
        kind: "invite",
        email: "new@example.com",
        access: "view",
      }),
    ).toEqual({ ok: false, error: "Only an admin can invite people." });
    expect(userCount()).toBe(before);
  });

  it("explains a bad email", () => {
    expect(
      shareChange(db, admin, deckId, {
        kind: "invite",
        email: "nope",
        access: "view",
      }),
    ).toEqual({ ok: false, error: "Enter a valid email address" });
  });
});

describe("shareView", () => {
  it("gives the owner the dialog data", () => {
    expect(shareView(db, admin, deckId, "http://x/sign-in")).toEqual({
      owner: { name: "Olga", email: "owner@example.com" },
      shares: listShares(db, deckId),
      candidates: [
        { userId: "b", name: "Bea", email: "b@example.com" },
        { userId: "stranger", name: "", email: "stranger@example.com" },
      ],
      canInvite: true,
      signInUrl: "http://x/sign-in",
    });
  });

  it("gives the sign-in link only to an admin", () => {
    expect(shareView(db, owner, deckId, "http://x/sign-in")).toMatchObject({
      canInvite: false,
      signInUrl: null,
    });
  });

  it("gives nothing to anyone else", () => {
    expect(
      shareView(db, { id: "uploader", role: "admin" }, deckId, "u"),
    ).toBeNull();
  });
});
