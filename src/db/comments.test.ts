import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { colourFor } from "@/lib/comments/colours";
import type { CommentActor, GuestActor } from "@/lib/comments/rules";
import type { Db } from "./client";
import {
  CommentError,
  countGuestNotesSince,
  deleteNote,
  editNote,
  findThread,
  insertReply,
  insertThread,
  listThreads,
  listThreadsElsewhere,
  openThreadsElsewhere,
  type Spot,
  setResolved,
} from "./comments";
import { addVersion, createDeck, deckAccess, deleteDeck } from "./decks";
import { createLink } from "./links";
import { comment, user } from "./schema";
import { setShare } from "./shares";
import { createTestDb } from "./test-db";

let db: Db;
let deckId: string;
let v1: string;
let v2: string;
let linkId: string;

const pdf = {
  originalName: "a.pdf",
  kind: "pdf" as const,
  sizeBytes: 1,
  sha256: "x",
};
const spot: Spot = {
  slideKey: "1",
  slideIndex: 0,
  x: 0.1,
  y: 0.2,
  w: null,
  h: null,
};
const at = (minutes: number) =>
  new Date(Date.UTC(2026, 11, 1) + minutes * 60_000);

const teamActor = (userId: string): CommentActor => ({
  kind: "user",
  userId,
  access: deckAccess(db, deckId, userId),
});
const guest = (email: string, visitorId: string): GuestActor => ({
  kind: "guest",
  email,
  verified: false,
  visitorId,
  linkId,
});

const me = () => teamActor("me");
const sam = () => teamActor("sam");

beforeEach(() => {
  db = createTestDb();
  db.insert(user).values({ id: "me", name: "Me", email: "me@team.com" }).run();
  db.insert(user)
    .values({ id: "sam", name: "Sam", email: "sam@team.com" })
    .run();
  const created = createDeck(db, {
    ownerId: "me",
    title: "Pitch",
    kind: "pdf",
    version: pdf,
  });
  deckId = created.deck.id;
  v1 = created.version.id;
  v2 = addVersion(db, deckId, "me", pdf).id;
  setShare(db, deckId, "sam", "view");
  linkId = createLink(db, deckId).id;
});

describe("insertThread and listThreads", () => {
  it("lists a thread for its owner with every permission", () => {
    insertThread(db, me(), deckId, v1, spot, "Hello", undefined, at(0));
    const threads = listThreads(db, me(), deckId, v1);
    expect(threads).toHaveLength(1);
    expect(threads[0]).toMatchObject({
      number: 1,
      authorName: "Me",
      guest: false,
      body: "Hello",
      versionNumber: 1,
      slideKey: "1",
      w: null,
      h: null,
      resolved: false,
      canEdit: true,
      canDelete: true,
      canResolve: true,
      replies: [],
    });
  });

  it("shows a guest only their own threads, the team everything", () => {
    insertThread(
      db,
      guest("jan@x.com", "b1"),
      deckId,
      v1,
      spot,
      "From jan",
      undefined,
      at(0),
    );
    insertThread(db, me(), deckId, v1, spot, "Team", undefined, at(1));
    const jan = guest("jan@x.com", "b1");
    expect(listThreads(db, jan, deckId, v1).map((t) => t.body)).toEqual([
      "From jan",
    ]);
    expect(listThreads(db, sam(), deckId, v1)).toHaveLength(2);
    expect(listThreads(db, guest("jan@x.com", "b2"), deckId, v1)).toEqual([]);
  });

  it("stores the guest email lowercase", () => {
    const row = insertThread(
      db,
      guest("Jan@X.com", "b1"),
      deckId,
      v1,
      spot,
      "Hi",
    );
    expect(row.authorEmail).toBe("jan@x.com");
    expect(row.linkId).toBe(linkId);
    expect(row.authorVisitorId).toBe("b1");
  });

  it("numbers threads by creation time", () => {
    insertThread(db, me(), deckId, v1, spot, "A", undefined, at(0));
    insertThread(db, me(), deckId, v1, spot, "B", undefined, at(1));
    expect(listThreads(db, me(), deckId, v1).map((t) => t.number)).toEqual([
      1, 2,
    ]);
  });

  it("keeps a thread number when an earlier thread is deleted", () => {
    const first = insertThread(
      db,
      me(),
      deckId,
      v1,
      spot,
      "A",
      undefined,
      at(0),
    );
    insertThread(db, me(), deckId, v1, spot, "B", undefined, at(1));
    deleteNote(db, me(), deckId, first.id);
    const threads = listThreads(db, me(), deckId, v1);
    expect(threads.map((t) => [t.body, t.number])).toEqual([["B", 2]]);
  });

  it("numbers a guest's threads among their own only", () => {
    const jan = guest("jan@x.com", "b1");
    insertThread(db, me(), deckId, v1, spot, "T1", undefined, at(0));
    insertThread(db, me(), deckId, v1, spot, "T2", undefined, at(1));
    insertThread(db, jan, deckId, v1, spot, "Jan", undefined, at(2));
    expect(listThreads(db, jan, deckId, v1).map((t) => t.number)).toEqual([1]);
    expect(listThreads(db, me(), deckId, v1)[2].number).toBe(3);
  });
});

describe("insertReply", () => {
  it("lets the team reply to a guest thread and the guest sees it", () => {
    const jan = guest("jan@x.com", "b1");
    const thread = insertThread(
      db,
      jan,
      deckId,
      v1,
      spot,
      "Q",
      undefined,
      at(0),
    );
    insertReply(db, sam(), deckId, thread.id, "A", undefined, at(1));
    const [view] = listThreads(db, jan, deckId, v1);
    expect(view.replies).toHaveLength(1);
    expect(view.replies[0]).toMatchObject({ authorName: "Sam", body: "A" });
  });

  it("throws not_found for an unknown id", () => {
    expect(() => insertReply(db, me(), deckId, "nope", "A")).toThrow(
      expect.objectContaining({ code: "not_found" }),
    );
  });

  it("throws not_found when a guest replies to a team thread", () => {
    const thread = insertThread(db, me(), deckId, v1, spot, "Team");
    expect(() =>
      insertReply(db, guest("jan@x.com", "b1"), deckId, thread.id, "A"),
    ).toThrow(expect.objectContaining({ code: "not_found" }));
  });

  it("throws not_found when given a reply id", () => {
    const thread = insertThread(db, me(), deckId, v1, spot, "Team");
    const reply = insertReply(db, me(), deckId, thread.id, "R");
    expect(() => insertReply(db, me(), deckId, reply.id, "R2")).toThrow(
      CommentError,
    );
  });
});

describe("editNote", () => {
  it("forbids a non-author and lets the author edit", () => {
    const thread = insertThread(db, me(), deckId, v1, spot, "Old");
    expect(() => editNote(db, sam(), deckId, thread.id, "X")).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );
    editNote(db, me(), deckId, thread.id, "New", at(5));
    const [view] = listThreads(db, me(), deckId, v1);
    expect(view).toMatchObject({ body: "New", edited: true });
  });

  it("forbids editing a deleted note", () => {
    const thread = insertThread(db, me(), deckId, v1, spot, "Old");
    insertReply(db, me(), deckId, thread.id, "R");
    deleteNote(db, me(), deckId, thread.id);
    expect(() => editNote(db, me(), deckId, thread.id, "X")).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );
  });
});

describe("deleteNote", () => {
  it("keeps a thread with replies, body null", () => {
    const thread = insertThread(db, me(), deckId, v1, spot, "Old");
    insertReply(db, sam(), deckId, thread.id, "R");
    deleteNote(db, me(), deckId, thread.id);
    const [view] = listThreads(db, me(), deckId, v1);
    expect(view.body).toBeNull();
    expect(view.replies).toHaveLength(1);
  });

  it("drops a thread without replies", () => {
    const thread = insertThread(db, me(), deckId, v1, spot, "Old");
    deleteNote(db, me(), deckId, thread.id);
    expect(listThreads(db, me(), deckId, v1)).toEqual([]);
  });

  it("leaves a deleted reply out", () => {
    const thread = insertThread(db, me(), deckId, v1, spot, "Old");
    const reply = insertReply(db, sam(), deckId, thread.id, "R");
    deleteNote(db, sam(), deckId, reply.id);
    expect(listThreads(db, me(), deckId, v1)[0].replies).toEqual([]);
  });
});

describe("setResolved", () => {
  it("lets a guest resolve their own thread, not another guest's", () => {
    const jan = guest("jan@x.com", "b1");
    const thread = insertThread(db, jan, deckId, v1, spot, "Q");
    expect(() =>
      setResolved(db, guest("piet@x.com", "b3"), deckId, thread.id, true),
    ).toThrow(expect.objectContaining({ code: "not_found" }));
    setResolved(db, jan, deckId, thread.id, true);
    expect(listThreads(db, jan, deckId, v1)[0].resolved).toBe(true);
    const row = db
      .select()
      .from(comment)
      .where(eq(comment.id, thread.id))
      .get();
    expect(row?.resolvedBy).toBe("jan@x.com");
    setResolved(db, jan, deckId, thread.id, false);
    expect(listThreads(db, jan, deckId, v1)[0].resolved).toBe(false);
  });
});

describe("versions", () => {
  it("scopes threads to their version and counts open ones elsewhere", () => {
    const thread = insertThread(db, me(), deckId, v1, spot, "A");
    expect(listThreads(db, me(), deckId, v2)).toEqual([]);
    expect(openThreadsElsewhere(db, me(), deckId, v2)).toEqual({
      count: 1,
      newest: 1,
    });
    setResolved(db, me(), deckId, thread.id, true);
    expect(openThreadsElsewhere(db, me(), deckId, v2)).toEqual({
      count: 0,
      newest: null,
    });
  });

  it("lists visible threads on other versions with their own numbers", () => {
    const jan = guest("jan@x.com", "b1");
    insertThread(db, jan, deckId, v1, spot, "Old", undefined, at(0));
    insertThread(db, me(), deckId, v1, spot, "Team", undefined, at(1));
    insertThread(db, jan, deckId, v2, spot, "New", undefined, at(2));
    const older = listThreadsElsewhere(db, jan, deckId, v2);
    expect(older.map((t) => [t.body, t.versionNumber, t.number])).toEqual([
      ["Old", 1, 1],
    ]);
    expect(
      listThreadsElsewhere(db, me(), deckId, v2).map((t) => t.number),
    ).toEqual([1, 2]);
  });

  it("sorts threads elsewhere by newest version, then number", () => {
    const v3 = addVersion(db, deckId, "me", pdf).id;
    insertThread(db, me(), deckId, v1, spot, "v1 #1", undefined, at(0));
    insertThread(db, me(), deckId, v2, spot, "v2 #1", undefined, at(1));
    insertThread(db, me(), deckId, v1, spot, "v1 #2", undefined, at(2));
    insertThread(db, me(), deckId, v2, spot, "v2 #2", undefined, at(3));
    const older = listThreadsElsewhere(db, me(), deckId, v3);
    expect(older.map((t) => t.body)).toEqual([
      "v2 #1",
      "v2 #2",
      "v1 #1",
      "v1 #2",
    ]);
  });

  it("finds a thread's version number", () => {
    const thread = insertThread(db, me(), deckId, v2, spot, "A");
    expect(findThread(db, me(), deckId, thread.id)).toEqual({
      versionNumber: 2,
    });
    expect(findThread(db, guest("jan@x.com", "b1"), deckId, thread.id)).toBe(
      null,
    );
  });
});

describe("countGuestNotesSince", () => {
  it("counts a guest's notes on this link since a time, deleted ones too", () => {
    const jan = guest("jan@x.com", "b1");
    const old = insertThread(db, jan, deckId, v1, spot, "A", undefined, at(0));
    const kept = insertThread(db, jan, deckId, v1, spot, "B", undefined, at(5));
    insertReply(db, jan, deckId, kept.id, "C", undefined, at(6));
    deleteNote(db, jan, deckId, kept.id);
    insertThread(db, guest("eve@x.com", "b2"), deckId, v1, spot, "D");
    insertReply(db, me(), deckId, old.id, "Team", undefined, at(7));
    expect(countGuestNotesSince(db, guest("Jan@X.com", "b1"), at(1))).toBe(2);
    expect(countGuestNotesSince(db, jan, at(0))).toBe(3);
    const elsewhere = { ...jan, linkId: "other" };
    expect(countGuestNotesSince(db, elsewhere, at(0))).toBe(0);
  });

  it("counts an unverified guest's notes from their browser only", () => {
    insertThread(db, guest("jan@x.com", "b1"), deckId, v1, spot, "A");
    expect(countGuestNotesSince(db, guest("jan@x.com", "b2"), at(0))).toBe(0);
  });

  it("counts a verified guest's notes from every browser", () => {
    const verified = (visitorId: string) => ({
      ...guest("jan@x.com", visitorId),
      verified: true,
    });
    insertThread(db, verified("b1"), deckId, v1, spot, "A");
    expect(countGuestNotesSince(db, verified("b2"), at(0))).toBe(1);
  });
});

describe("note colours", () => {
  it("gives each author's notes a palette colour, so a thread can mix them", () => {
    const jan = guest("Jan@x.com", "b1");
    const thread = insertThread(db, jan, deckId, v1, spot, "A");
    insertReply(db, me(), deckId, thread.id, "B");
    const [view] = listThreads(db, me(), deckId, v1);
    expect(view.colour).toBe(colourFor("e:jan@x.com"));
    expect(view.replies[0].colour).toBe(colourFor("u:me"));
  });

  it("colours a former member's notes by their thread", () => {
    const thread = insertThread(db, sam(), deckId, v1, spot, "A");
    insertReply(db, me(), deckId, thread.id, "B");
    db.delete(user).where(eq(user.id, "sam")).run();
    const [view] = listThreads(db, me(), deckId, v1);
    expect(view.colour).toBe(colourFor(`n:${thread.id}`));
  });
});

describe("deleted users and decks", () => {
  it("shows Former member for a deleted user", () => {
    insertThread(db, sam(), deckId, v1, spot, "Hi");
    db.delete(user).where(eq(user.id, "sam")).run();
    expect(listThreads(db, me(), deckId, v1)[0].authorName).toBe(
      "Former member",
    );
  });

  it("cascades when the deck is deleted", () => {
    insertThread(db, me(), deckId, v1, spot, "Hi");
    deleteDeck(db, deckId);
    expect(db.select().from(comment).all()).toEqual([]);
  });
});

describe("access and hidden threads", () => {
  it("refuses a thread from a user without access", () => {
    db.insert(user)
      .values({ id: "eve", name: "Eve", email: "eve@x.com" })
      .run();
    expect(() =>
      insertThread(db, teamActor("eve"), deckId, v1, spot, "Hi"),
    ).toThrow(expect.objectContaining({ code: "not_found" }));
  });

  it("refuses a version of another deck", () => {
    const other = createDeck(db, {
      ownerId: "me",
      title: "Other",
      kind: "pdf",
      version: pdf,
    });
    expect(() =>
      insertThread(db, me(), deckId, other.version.id, spot, "Hi"),
    ).toThrow(expect.objectContaining({ code: "not_found" }));
  });

  it("treats a deleted first note without replies as gone", () => {
    const thread = insertThread(db, me(), deckId, v1, spot, "Old");
    deleteNote(db, me(), deckId, thread.id);
    const gone = expect.objectContaining({ code: "not_found" });
    expect(() => insertReply(db, me(), deckId, thread.id, "R")).toThrow(gone);
    expect(() => setResolved(db, me(), deckId, thread.id, true)).toThrow(gone);
    expect(() => editNote(db, me(), deckId, thread.id, "X")).toThrow(gone);
    expect(listThreads(db, me(), deckId, v1)).toEqual([]);
  });

  it("still allows a reply under a deleted first note with live replies", () => {
    const thread = insertThread(db, me(), deckId, v1, spot, "Old");
    insertReply(db, sam(), deckId, thread.id, "R");
    deleteNote(db, me(), deckId, thread.id);
    insertReply(db, sam(), deckId, thread.id, "R2");
    expect(listThreads(db, me(), deckId, v1)[0].replies).toHaveLength(2);
  });
});
