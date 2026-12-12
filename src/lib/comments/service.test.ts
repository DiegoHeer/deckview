import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { addVersion, createDeck, deckAccess } from "@/db/decks";
import { createLink } from "@/db/links";
import { user } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { logger } from "@/lib/log";
import { notifyComment } from "@/lib/mail";
import type { CommentActor, GuestActor } from "./rules";
import {
  applyCommentChange,
  COMMENT_ERRORS,
  commentsView,
  GUEST_NOTE_LIMIT,
  GUEST_NOTE_WINDOW_MS,
} from "./service";

vi.mock("@/lib/mail", () => ({ notifyComment: vi.fn() }));

let db: Db;
let deckId: string;
let jan: GuestActor;

const pdf = {
  originalName: "a.pdf",
  kind: "pdf" as const,
  sizeBytes: 1,
  sha256: "x",
};
const spot = { slideKey: "1", slideIndex: 0, x: 0.1, y: 0.2, w: null, h: null };
const me = (): CommentActor => ({
  kind: "user",
  userId: "me",
  access: deckAccess(db, deckId, "me"),
});

function startThread() {
  const result = applyCommentChange(db, me(), deckId, 1, {
    kind: "thread",
    version: 1,
    spot,
    body: "Hello",
  });
  if (!result.ok) throw new Error(result.error);
  return result;
}

beforeEach(() => {
  vi.mocked(notifyComment).mockClear();
  db = createTestDb();
  db.insert(user).values({ id: "me", name: "Me", email: "me@team.com" }).run();
  deckId = createDeck(db, {
    ownerId: "me",
    title: "Pitch",
    kind: "pdf",
    version: pdf,
  }).deck.id;
  addVersion(db, deckId, "me", pdf);
  jan = {
    kind: "guest",
    email: "jan@x.com",
    verified: false,
    visitorId: "b1",
    linkId: createLink(db, deckId).id,
  };
});

describe("applyCommentChange", () => {
  it("notifies after a thread and after a reply, not after a failure", () => {
    const { noteId } = startThread();
    expect(notifyComment).toHaveBeenLastCalledWith(noteId);
    const reply = applyCommentChange(db, me(), deckId, 1, {
      kind: "reply",
      threadId: noteId ?? "",
      body: "Yes",
    });
    expect(notifyComment).toHaveBeenLastCalledWith(
      reply.ok ? reply.noteId : "",
    );
    vi.mocked(notifyComment).mockClear();
    applyCommentChange(db, me(), deckId, 1, {
      kind: "thread",
      version: 1,
      spot,
      body: " ",
    });
    expect(notifyComment).not.toHaveBeenCalled();
  });

  it("rejects an empty body", () => {
    const result = applyCommentChange(db, me(), deckId, 1, {
      kind: "thread",
      version: 1,
      spot,
      body: "  ",
    });
    expect(result).toEqual({ ok: false, error: "Write 1 to 2000 characters." });
  });

  it("rejects a bad spot", () => {
    const result = applyCommentChange(db, me(), deckId, 1, {
      kind: "thread",
      version: 1,
      spot: { ...spot, x: 2 },
      body: "Hi",
    });
    expect(result).toEqual({ ok: false, error: "Pick a spot on the slide." });
  });

  it("stores an area and returns it in the view", () => {
    const area = { ...spot, w: 0.3, h: 0.2 };
    applyCommentChange(db, me(), deckId, 1, {
      kind: "thread",
      version: 1,
      spot: area,
      body: "Here",
    });
    const view = commentsView(db, me(), deckId, 1);
    expect(view?.threads[0]).toMatchObject({ w: 0.3, h: 0.2 });
  });

  it("rejects a forged area", () => {
    const result = applyCommentChange(db, me(), deckId, 1, {
      kind: "thread",
      version: 1,
      spot: { ...spot, x: 0.8, w: 0.5, h: 0.2 },
      body: "Hi",
    });
    expect(result).toEqual({ ok: false, error: COMMENT_ERRORS.invalid_spot });
  });

  it("accepts an empty slide key", () => {
    const result = applyCommentChange(db, me(), deckId, 1, {
      kind: "thread",
      version: 1,
      spot: { ...spot, slideKey: "", slideIndex: null },
      body: "Hi",
    });
    expect(result.ok).toBe(true);
  });

  it("rejects a bad slide key or index", () => {
    const longKey = { ...spot, slideKey: "k".repeat(201) };
    const badIndex = { ...spot, slideIndex: -1 };
    for (const bad of [longKey, badIndex]) {
      const result = applyCommentChange(db, me(), deckId, 1, {
        kind: "thread",
        version: 1,
        spot: bad,
        body: "Hi",
      });
      expect(result).toEqual({ ok: false, error: COMMENT_ERRORS.invalid_spot });
    }
  });

  it("adds a thread and returns the view and note id", () => {
    const result = startThread();
    expect(result.view.threads).toHaveLength(1);
    expect(result.noteId).toBe(result.view.threads[0].id);
  });

  it("adds a reply, edits, resolves and deletes", () => {
    const { noteId: threadId } = startThread();
    const reply = applyCommentChange(db, me(), deckId, 1, {
      kind: "reply",
      threadId: threadId as string,
      body: "Re",
    });
    expect(reply.ok && reply.view.threads[0].replies).toHaveLength(1);
    const replyId = reply.ok ? reply.noteId : undefined;

    const edit = applyCommentChange(db, me(), deckId, 1, {
      kind: "edit",
      noteId: replyId as string,
      body: "Changed",
    });
    expect(edit.ok && edit.view.threads[0].replies[0].body).toBe("Changed");

    const resolve = applyCommentChange(db, me(), deckId, 1, {
      kind: "resolve",
      threadId: threadId as string,
      resolved: true,
    });
    expect(resolve.ok && resolve.view.threads[0].resolved).toBe(true);

    const del = applyCommentChange(db, me(), deckId, 1, {
      kind: "delete",
      noteId: replyId as string,
    });
    expect(del.ok && del.view.threads[0].replies).toHaveLength(0);
  });

  it("maps a missing note to the not_found message", () => {
    const result = applyCommentChange(db, me(), deckId, 1, {
      kind: "delete",
      noteId: "nope",
    });
    expect(result).toEqual({ ok: false, error: COMMENT_ERRORS.not_found });
  });

  it("fails for an unknown version", () => {
    const result = applyCommentChange(db, me(), deckId, 99, {
      kind: "thread",
      version: 99,
      spot,
      body: "Hi",
    });
    expect(result.ok).toBe(false);
  });

  it("writes nothing for reply or edit with an unknown version", () => {
    const { noteId } = startThread();
    const id = noteId as string;
    const reply = applyCommentChange(db, me(), deckId, 99, {
      kind: "reply",
      threadId: id,
      body: "Re",
    });
    const edit = applyCommentChange(db, me(), deckId, 99, {
      kind: "edit",
      noteId: id,
      body: "Changed",
    });
    expect([reply.ok, edit.ok]).toEqual([false, false]);
    const [thread] = commentsView(db, me(), deckId, 1)?.threads ?? [];
    expect(thread.replies).toHaveLength(0);
    expect(thread.body).toBe("Hello");
  });

  it("writes nothing when the thread version differs from the view", () => {
    const result = applyCommentChange(db, me(), deckId, 1, {
      kind: "thread",
      version: 2,
      spot,
      body: "Hi",
    });
    expect(result).toEqual({ ok: false, error: COMMENT_ERRORS.not_found });
    expect(commentsView(db, me(), deckId, 2)?.threads).toHaveLength(0);
  });

  it("fails for a user without access", () => {
    const stranger: CommentActor = {
      kind: "user",
      userId: "x",
      access: null,
    };
    const result = applyCommentChange(db, stranger, deckId, 1, {
      kind: "thread",
      version: 1,
      spot,
      body: "Hi",
    });
    expect(result).toEqual({ ok: false, error: COMMENT_ERRORS.not_found });
  });

  it("catches a database error", () => {
    const actor = me();
    db.$client.close();
    const log = vi.spyOn(logger("comments"), "error");
    const result = applyCommentChange(db, actor, deckId, 1, {
      kind: "thread",
      version: 1,
      spot,
      body: "Hi",
    });
    expect(result).toEqual({
      ok: false,
      error: "Could not save the comment. Try again.",
    });
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});

describe("guest note limit", () => {
  const at = (minutes: number) =>
    new Date(Date.UTC(2026, 11, 1) + minutes * 60_000);
  const add = (minutes: number) =>
    applyCommentChange(
      db,
      jan,
      deckId,
      1,
      { kind: "thread", version: 1, spot, body: "Hi" },
      {},
      at(minutes),
    );

  it("refuses the 31st note within an hour, allows one an hour later", () => {
    expect(GUEST_NOTE_LIMIT).toBe(30);
    expect(GUEST_NOTE_WINDOW_MS).toBe(3_600_000);
    for (let i = 0; i < 30; i++) expect(add(0).ok).toBe(true);
    expect(add(1)).toEqual({
      ok: false,
      error: "You have posted a lot of comments. Try again later.",
    });
    const reply = applyCommentChange(
      db,
      jan,
      deckId,
      1,
      { kind: "reply", threadId: firstThreadId(), body: "Re" },
      {},
      at(1),
    );
    expect(reply.ok).toBe(false);
    expect(add(61).ok).toBe(true);
  });

  it("does not limit the team", () => {
    for (let i = 0; i < 31; i++) expect(startThread().ok).toBe(true);
  });

  function firstThreadId() {
    return commentsView(db, jan, deckId, 1)?.threads[0].id ?? "";
  }
});

describe("commentsView", () => {
  it("returns null for an unknown version", () => {
    expect(commentsView(db, me(), deckId, 99)).toBeNull();
  });

  it("returns threads and the elsewhere summary", () => {
    startThread();
    expect(commentsView(db, me(), deckId, 2)).toEqual({
      version: 2,
      threads: [],
      elsewhere: { count: 1, newest: 1 },
      older: [],
    });
  });

  it("lists threads of other versions as text when asked", () => {
    applyCommentChange(db, jan, deckId, 1, {
      kind: "thread",
      version: 1,
      spot,
      body: "On v1",
    });
    const view = commentsView(db, jan, deckId, 2, { olderAsText: true });
    expect(view?.threads).toEqual([]);
    expect(view?.older.map((t) => t.body)).toEqual(["On v1"]);
    expect(view?.elsewhere).toEqual({ count: 0, newest: null });
    expect(commentsView(db, jan, deckId, 2)?.older).toEqual([]);
  });
});
