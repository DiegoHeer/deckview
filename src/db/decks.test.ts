import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { markSeen } from "./analytics";
import type { Db } from "./client";
import {
  addVersion,
  createDeck,
  currentVersion,
  deckAccess,
  deleteDeck,
  getDeck,
  getVersion,
  listOrphanedDecks,
  listVersions,
  listViewerVersions,
  listWorkspace,
  type NewVersion,
  reassignDeck,
  renameDeck,
  restoreVersion,
  setThumbStamp,
} from "./decks";
import {
  createLink,
  findLinkByName,
  isLinkNameTaken,
  revokeLink,
  setLinkOptions,
} from "./links";
import {
  comment,
  type DeckVersion,
  deckShare,
  deckVersion,
  linkVisit,
  user,
} from "./schema";
import { createTestDb } from "./test-db";
import { startVisit } from "./visits";

let db: Db;

const file = (sha256 = "sha-1"): NewVersion => ({
  originalName: "pitch.html",
  kind: "html",
  sizeBytes: 1234,
  sha256,
});

function addUser(id: string, role: "admin" | "member" = "member") {
  db.insert(user)
    .values({ id, name: id, email: `${id}@example.com`, role })
    .run();
}

function newDeck(ownerId: string, title = "Pitch") {
  return createDeck(db, { ownerId, title, kind: "html", version: file() }).deck;
}

function share(deckId: string, userId: string, access: "view" | "upload") {
  db.insert(deckShare).values({ deckId, userId, access }).run();
}

beforeEach(() => {
  db = createTestDb();
  addUser("owner");
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createDeck", () => {
  it("stores version 1", () => {
    const { deck, version } = createDeck(db, {
      ownerId: "owner",
      title: "Pitch",
      kind: "html",
      version: file(),
    });
    expect(version.number).toBe(1);
    expect(version.filePath).toBe(`decks/${deck.id}/v1/original.html`);
    expect(version.kind).toBe("html");
    expect(version.uploadedBy).toBe("owner");
  });
});

describe("addVersion", () => {
  it("numbers versions per deck", () => {
    const a = newDeck("owner", "A");
    const b = newDeck("owner", "B");
    addVersion(db, a.id, "owner", file());
    addVersion(db, b.id, "owner", file());
    addVersion(db, a.id, "owner", file());

    expect(listVersions(db, a.id).map((v) => v.number)).toEqual([3, 2, 1]);
    expect(listVersions(db, b.id).map((v) => v.number)).toEqual([2, 1]);
  });

  it("bumps the deck's updatedAt", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T10:00:00Z"));
    const deck = newDeck("owner");
    vi.setSystemTime(new Date("2026-01-02T10:00:00Z"));
    addVersion(db, deck.id, "owner", file());

    const [mine] = listWorkspace(db, "owner").mine;
    expect(mine.updatedAt.toISOString()).toBe("2026-01-02T10:00:00.000Z");
  });
});

describe("file type", () => {
  it("rejects an extension that could leave the deck folder", () => {
    const deck = newDeck("owner");
    const bad = {
      ...file(),
      kind: "html/../../../app.db",
    } as unknown as NewVersion;
    expect(() => addVersion(db, deck.id, "owner", bad)).toThrow(
      /unsupported file type/,
    );
    expect(listVersions(db, deck.id)).toHaveLength(1);
  });
});

describe("restoreVersion", () => {
  it("makes an old version current without copying", () => {
    const deck = newDeck("owner");
    const v1 = currentVersion(db, deck.id);
    addVersion(db, deck.id, "owner", file("sha-2"));

    const restored = restoreVersion(db, deck.id, 1, "owner");

    expect(restored.number).toBe(3);
    expect(restored.filePath).toBe(v1?.filePath);
    expect(restored.sha256).toBe("sha-1");
    expect(restored.restoredFrom).toBe(v1?.id);
    expect(restored.note).toBe("Restored from v1");
    expect(currentVersion(db, deck.id)?.id).toBe(restored.id);
  });

  it("keeps the kind of the old version", () => {
    const deck = newDeck("owner");
    addVersion(db, deck.id, "owner", { ...file("sha-2"), kind: "zip" });
    addVersion(db, deck.id, "owner", file("sha-3"));

    const restored = restoreVersion(db, deck.id, 2, "owner");

    expect(restored.kind).toBe("zip");
    expect(getDeck(db, deck.id)?.kind).toBe("zip");
  });

  it("throws for a missing version", () => {
    const deck = newDeck("owner");
    expect(() => restoreVersion(db, deck.id, 9, "owner")).toThrow(
      /version not found/,
    );
  });
});

describe("listViewerVersions", () => {
  it("lists newest first with the uploader's name", () => {
    addUser("ana");
    db.update(user).set({ name: "" }).where(eq(user.id, "ana")).run();
    const deck = newDeck("owner");
    share(deck.id, "ana", "upload");
    addVersion(db, deck.id, "ana", file("sha-2"));
    restoreVersion(db, deck.id, 1, "owner");

    const versions = listViewerVersions(db, deck.id);
    expect(versions.map((v) => v.number)).toEqual([3, 2, 1]);
    expect(versions.map((v) => v.uploaderName)).toEqual([
      "owner",
      "ana@example.com",
      "owner",
    ]);
    expect(versions[0].note).toBe("Restored from v1");
    expect(versions[0].sizeBytes).toBe(1234);
    expect(versions[0].createdAt).toBeInstanceOf(Date);
  });

  it("gives null for an uploader who is gone", () => {
    addUser("ana");
    const deck = newDeck("owner");
    addVersion(db, deck.id, "ana", file("sha-2"));
    db.delete(user).where(eq(user.id, "ana")).run();
    expect(listViewerVersions(db, deck.id)[0].uploaderName).toBeNull();
  });
});

describe("getVersion", () => {
  it("finds a version by id", () => {
    const deck = newDeck("owner");
    const v1 = currentVersion(db, deck.id);
    expect(getVersion(db, v1?.id ?? "")?.number).toBe(1);
    expect(getVersion(db, "missing")).toBeUndefined();
  });
});

describe("deckAccess", () => {
  it("tells owner, upload, view and none apart", () => {
    addUser("uploader");
    addUser("viewer");
    addUser("stranger");
    const deck = newDeck("owner");
    share(deck.id, "uploader", "upload");
    share(deck.id, "viewer", "view");

    expect(deckAccess(db, deck.id, "owner")).toBe("owner");
    expect(deckAccess(db, deck.id, "uploader")).toBe("upload");
    expect(deckAccess(db, deck.id, "viewer")).toBe("view");
    expect(deckAccess(db, deck.id, "stranger")).toBeNull();
  });
});

describe("listWorkspace thumbStamp", () => {
  beforeEach(() => {
    addUser("viewer");
  });

  const stamps = () => ({
    mine: listWorkspace(db, "owner").mine[0].thumbStamp,
    shared: listWorkspace(db, "viewer").sharedWithMe[0].thumbStamp,
  });

  it("is null without a picture", () => {
    const { id } = newDeck("owner");
    share(id, "viewer", "view");

    expect(stamps()).toEqual({ mine: null, shared: null });
  });

  it("follows the current version", () => {
    const { id } = newDeck("owner");
    share(id, "viewer", "view");
    setThumbStamp(db, currentVersion(db, id) as DeckVersion, 111);
    const v2 = addVersion(db, id, "owner", file("sha-2"));

    expect(stamps()).toEqual({ mine: null, shared: null });

    setThumbStamp(db, v2, 222);

    expect(stamps()).toEqual({ mine: 222, shared: 222 });
  });

  it("is copied to a restored version", () => {
    const { id } = newDeck("owner");
    setThumbStamp(db, currentVersion(db, id) as DeckVersion, 111);
    addVersion(db, id, "owner", file("sha-2"));
    restoreVersion(db, id, 1, "owner");

    expect(listWorkspace(db, "owner").mine[0].thumbStamp).toBe(111);
  });

  it("does not expose the file path", () => {
    newDeck("owner");

    expect(listWorkspace(db, "owner").mine[0]).not.toHaveProperty("filePath");
  });
});

describe("listWorkspace", () => {
  it("hides other users' private decks, also from an admin", () => {
    addUser("admin", "admin");
    const own = newDeck("admin", "Admin deck");
    newDeck("owner", "Private");
    const shared = newDeck("owner", "Shared");
    share(shared.id, "admin", "view");

    const { mine, sharedWithMe } = listWorkspace(db, "admin");

    expect(mine.map((d) => d.id)).toEqual([own.id]);
    expect(sharedWithMe).toHaveLength(1);
    expect(sharedWithMe[0]).toMatchObject({ id: shared.id, access: "view" });
  });

  it("lists newest first", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T10:00:00Z"));
    const older = newDeck("owner", "Older");
    vi.setSystemTime(new Date("2026-01-02T10:00:00Z"));
    const newer = newDeck("owner", "Newer");

    expect(listWorkspace(db, "owner").mine.map((d) => d.id)).toEqual([
      newer.id,
      older.id,
    ]);
  });

  it("gives version, access, owner name and share count", () => {
    addUser("uploader");
    addUser("viewer");
    const mineDeck = newDeck("owner", "Mine");
    addVersion(db, mineDeck.id, "owner", file());
    share(mineDeck.id, "uploader", "upload");
    share(mineDeck.id, "viewer", "view");

    expect(listWorkspace(db, "owner").mine[0]).toMatchObject({
      id: mineDeck.id,
      version: 2,
      access: "owner",
      ownerName: "owner",
      shareCount: 2,
    });
    expect(listWorkspace(db, "uploader").sharedWithMe[0]).toMatchObject({
      access: "upload",
      ownerName: "owner",
    });
    expect(listWorkspace(db, "viewer").sharedWithMe[0].access).toBe("view");
  });

  it("marks decks with an active public link", () => {
    const pitch = newDeck("owner");
    const isPublic = () => listWorkspace(db, "owner").mine[0].isPublic;
    expect(isPublic()).toBe(false);

    const link = createLink(db, pitch.id);
    expect(isPublic()).toBe(true);

    setLinkOptions(db, link.id, { expiresAt: new Date(Date.now() - 1000) });
    expect(isPublic()).toBe(false);

    setLinkOptions(db, link.id, { expiresAt: null });
    revokeLink(db, link.id);
    expect(isPublic()).toBe(false);
  });
});

describe("commitFiles", () => {
  const input = () => ({
    ownerId: "owner",
    title: "Pitch",
    kind: "html" as const,
    version: file(),
  });
  const fail = () => {
    throw new Error("disk full");
  };

  it("runs with the version folder", () => {
    const dirs: string[] = [];
    const { deck } = createDeck(db, input(), (dir) => dirs.push(dir));
    addVersion(db, deck.id, "owner", file(), (dir) => dirs.push(dir));
    expect(dirs).toEqual([`decks/${deck.id}/v1`, `decks/${deck.id}/v2`]);
  });

  it("rolls the deck back when it throws", () => {
    expect(() => createDeck(db, input(), fail)).toThrow(/disk full/);
    expect(listWorkspace(db, "owner").mine).toHaveLength(0);
  });

  it("rolls a version back when it throws", () => {
    const deck = newDeck("owner");
    expect(() => addVersion(db, deck.id, "owner", file(), fail)).toThrow(
      /disk full/,
    );
    expect(listVersions(db, deck.id)).toHaveLength(1);
  });
});

describe("deck kind", () => {
  it("follows the newest version and a restore", () => {
    const deck = newDeck("owner");
    addVersion(db, deck.id, "owner", { ...file(), kind: "zip" });
    expect(getDeck(db, deck.id)?.kind).toBe("zip");
    restoreVersion(db, deck.id, 1, "owner");
    expect(getDeck(db, deck.id)?.kind).toBe("html");
  });
});

const withCode = (code: string) => expect.objectContaining({ code });

describe("renameDeck", () => {
  it("trims the title", () => {
    const deck = newDeck("owner");
    renameDeck(db, deck.id, "  New  ");
    expect(getDeck(db, deck.id)?.title).toBe("New");
  });

  it.each(["", "   ", "x".repeat(121)])("rejects %j", (title) => {
    const deck = newDeck("owner");
    expect(() => renameDeck(db, deck.id, title)).toThrow(
      withCode("invalid_title"),
    );
  });

  it("throws not_found for a missing deck", () => {
    expect(() => renameDeck(db, "nope", "Title")).toThrow(
      withCode("not_found"),
    );
  });
});

describe("deleteDeck", () => {
  it("removes the deck, its versions and shares", () => {
    addUser("viewer");
    const deck = newDeck("owner");
    share(deck.id, "viewer", "view");
    deleteDeck(db, deck.id);
    expect(getDeck(db, deck.id)).toBeUndefined();
    expect(listVersions(db, deck.id)).toHaveLength(0);
    expect(listWorkspace(db, "viewer").sharedWithMe).toHaveLength(0);
  });

  it("keeps its public link, revoked, so the name is never reused", () => {
    const deck = newDeck("owner");
    const link = createLink(db, deck.id);
    deleteDeck(db, deck.id);
    const kept = findLinkByName(db, link.name);
    expect(kept?.deckId).toBeNull();
    expect(kept?.revokedAt).toBeInstanceOf(Date);
    expect(isLinkNameTaken(db, link.name)).toBe(true);
  });

  it("removes the visits of its links, with the emails visitors gave", () => {
    const deck = newDeck("owner");
    const link = createLink(db, deck.id);
    startVisit(db, {
      linkId: link.id,
      deckId: deck.id,
      email: "guest@customer.com",
      emailVerified: false,
      visitorId: "b1",
      userAgent: null,
    });
    deleteDeck(db, deck.id);
    expect(db.select().from(linkVisit).all()).toHaveLength(0);
  });

  it("throws not_found for a missing deck", () => {
    expect(() => deleteDeck(db, "nope")).toThrow(withCode("not_found"));
  });
});

describe("orphaned decks", () => {
  function orphan(title: string) {
    addUser("leaver");
    const deck = newDeck("leaver", title);
    db.delete(user).where(eq(user.id, "leaver")).run();
    return deck;
  }

  it("lists only decks without an owner", () => {
    newDeck("owner", "Owned");
    const lost = orphan("Lost");
    expect(listOrphanedDecks(db)).toEqual([
      expect.objectContaining({ id: lost.id, title: "Lost", version: 1 }),
    ]);
  });

  it("gives a deck a new owner and drops their share", () => {
    addUser("heir");
    const lost = orphan("Lost");
    share(lost.id, "heir", "view");
    reassignDeck(db, lost.id, "heir");
    const workspace = listWorkspace(db, "heir");
    expect(workspace.mine.map((d) => d.id)).toEqual([lost.id]);
    expect(workspace.sharedWithMe).toHaveLength(0);
  });

  it("refuses an owned deck, an unknown user and a missing deck", () => {
    const owned = newDeck("owner");
    const lost = orphan("Lost");
    expect(() => reassignDeck(db, owned.id, "owner")).toThrow(
      withCode("not_orphaned"),
    );
    expect(() => reassignDeck(db, lost.id, "ghost")).toThrow(
      withCode("no_such_user"),
    );
    expect(() => reassignDeck(db, "nope", "owner")).toThrow(
      withCode("not_found"),
    );
  });
});

describe("listWorkspace newViews", () => {
  const at = (minute: number) =>
    new Date(Date.UTC(2026, 11, 1) + minute * 60_000);

  function visitAt(deckId: string, minute: number, team = false) {
    const linkId = createLink(db, deckId).id;
    db.insert(linkVisit)
      .values({ linkId, deckId, team, createdAt: at(minute) })
      .run();
  }

  const mineNew = () => listWorkspace(db, "owner").mine[0].newViews;
  const sharedNew = (userId: string) =>
    listWorkspace(db, userId).sharedWithMe[0].newViews;

  it("counts new customer views since the user last looked", () => {
    const pitch = newDeck("owner");
    visitAt(pitch.id, 0);
    markSeen(db, "owner", pitch.id, at(1));
    visitAt(pitch.id, 2);
    expect(mineNew()).toBe(1);
  });

  it("counts all customer views when the user never looked", () => {
    const pitch = newDeck("owner");
    visitAt(pitch.id, 0);
    visitAt(pitch.id, 1);
    expect(mineNew()).toBe(2);
  });

  it("leaves team views out", () => {
    const pitch = newDeck("owner");
    visitAt(pitch.id, 0, true);
    expect(mineNew()).toBe(0);
  });

  it("keeps the count per user", () => {
    addUser("uploader");
    const pitch = newDeck("owner");
    share(pitch.id, "uploader", "upload");
    visitAt(pitch.id, 0);
    markSeen(db, "owner", pitch.id, at(1));
    expect(mineNew()).toBe(0);
    expect(sharedNew("uploader")).toBe(1);
  });

  it("gives view shares no count", () => {
    addUser("viewer");
    const pitch = newDeck("owner");
    share(pitch.id, "viewer", "view");
    visitAt(pitch.id, 0);
    expect(sharedNew("viewer")).toBe(0);
  });
});

describe("listWorkspace openComments", () => {
  function note(
    deckId: string,
    version: number,
    values: Partial<typeof comment.$inferInsert> = {},
  ) {
    const versionId = db
      .select({ id: deckVersion.id })
      .from(deckVersion)
      .where(
        and(eq(deckVersion.deckId, deckId), eq(deckVersion.number, version)),
      )
      .get()?.id as string;
    return db
      .insert(comment)
      .values({
        deckId,
        versionId,
        slideKey: "0",
        authorUserId: "owner",
        body: "hi",
        ...values,
      })
      .returning()
      .get().id;
  }

  it("counts open threads on the latest version only", () => {
    addUser("viewer");
    const { id } = newDeck("owner");
    note(id, 1);
    addVersion(db, id, "owner", file("sha-2"));
    const open = note(id, 2);
    note(id, 2);
    note(id, 2, { parentId: open });
    note(id, 2, { resolvedAt: new Date() });
    note(id, 2, { deletedAt: new Date() });
    share(id, "viewer", "view");

    expect(listWorkspace(db, "owner").mine[0].openComments).toBe(2);
    expect(listWorkspace(db, "viewer").sharedWithMe[0].openComments).toBe(2);
  });

  it("counts a deleted first note while a live reply keeps it open", () => {
    const { id } = newDeck("owner");
    const kept = note(id, 1, { deletedAt: new Date() });
    note(id, 1, { parentId: kept });
    const gone = note(id, 1, { deletedAt: new Date() });
    note(id, 1, { parentId: gone, deletedAt: new Date() });

    expect(listWorkspace(db, "owner").mine[0].openComments).toBe(1);
  });

  it("is 0 without comments", () => {
    newDeck("owner");

    expect(listWorkspace(db, "owner").mine[0].openComments).toBe(0);
  });
});
