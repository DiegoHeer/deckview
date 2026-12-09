import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import {
  deleteNote,
  insertReply,
  insertThread,
  type Spot,
} from "@/db/comments";
import { createDeck, deckAccess } from "@/db/decks";
import { createLink, revokeLink, setLinkOptions } from "@/db/links";
import { comment, user } from "@/db/schema";
import { removeShare, setShare } from "@/db/shares";
import { createTestDb } from "@/db/test-db";
import type { CommentActor, GuestActor } from "@/lib/comments/rules";
import { commentRecipients } from "./comment-recipients";

const APP = "http://localhost:3917";
const spot: Spot = {
  slideKey: "1",
  slideIndex: 0,
  x: 0.1,
  y: 0.2,
  w: null,
  h: null,
};

let db: Db;
let deckId: string;
let versionId: string;
let linkId: string;

const team = (userId: string): CommentActor => ({
  kind: "user",
  userId,
  access: deckAccess(db, deckId, userId),
});
const guest = (email: string, verified: boolean): GuestActor => ({
  kind: "guest",
  email,
  verified,
  visitorId: `visitor-${email}`,
  linkId,
});

function thread(actor: CommentActor, body = "Hello") {
  return insertThread(db, actor, deckId, versionId, spot, body);
}
function reply(actor: CommentActor, threadId: string, body = "Reply") {
  return insertReply(db, actor, deckId, threadId, body);
}
function recipientsOf(noteId: string) {
  return commentRecipients(db, noteId, APP)?.recipients;
}

beforeEach(() => {
  db = createTestDb();
  db.insert(user)
    .values({ id: "owner", name: "Olga", email: "Owner@Team.com" })
    .run();
  db.insert(user)
    .values({ id: "sam", name: "Sam", email: "sam@team.com" })
    .run();
  db.insert(user).values({ id: "kim", name: "", email: "kim@team.com" }).run();
  const created = createDeck(db, {
    ownerId: "owner",
    title: "Pitch",
    kind: "pdf",
    version: { originalName: "a.pdf", kind: "pdf", sizeBytes: 1, sha256: "x" },
  });
  deckId = created.deck.id;
  versionId = created.version.id;
  setShare(db, deckId, "sam", "view");
  setShare(db, deckId, "kim", "view");
  linkId = createLink(db, deckId, () => "brave-otter").id;
  setLinkOptions(db, linkId, {
    requireEmail: true,
    verifyEmail: true,
    allowComments: true,
  });
});

describe("commentRecipients", () => {
  it("mails the owner about a new thread from a teammate", () => {
    const note = thread(team("sam"), "Look here");
    expect(commentRecipients(db, note.id, APP)).toEqual({
      deckId,
      deckTitle: "Pitch",
      who: "Sam",
      body: "Look here",
      recipients: [
        {
          to: "owner@team.com",
          url: `${APP}/decks/${deckId}?comment=${note.id}`,
        },
      ],
    });
  });

  it("mails nobody when the owner starts the thread", () => {
    expect(recipientsOf(thread(team("owner")).id)).toEqual([]);
  });

  it("mails the thread writers and the owner about a reply, not the writer", () => {
    const start = thread(team("sam"));
    const note = reply(team("kim"), start.id);
    const url = `${APP}/decks/${deckId}?comment=${start.id}`;
    expect(recipientsOf(note.id)).toEqual([
      { to: "sam@team.com", url },
      { to: "owner@team.com", url },
    ]);
  });

  it("does not mail the owner twice or the owner as the writer", () => {
    const start = thread(team("sam"));
    reply(team("owner"), start.id);
    const note = reply(team("owner"), start.id);
    expect(recipientsOf(note.id)).toEqual([
      { to: "sam@team.com", url: `${APP}/decks/${deckId}?comment=${start.id}` },
    ]);
  });

  it("mails a person once when they wrote several notes in the thread", () => {
    const start = thread(team("sam"));
    reply(team("sam"), start.id);
    const note = reply(team("kim"), start.id);
    const url = `${APP}/decks/${deckId}?comment=${start.id}`;
    expect(recipientsOf(note.id)).toEqual([
      { to: "sam@team.com", url },
      { to: "owner@team.com", url },
    ]);
  });

  it("mails a member and a verified guest with the same email once", () => {
    const start = thread(guest("SAM@team.com", true));
    reply(team("sam"), start.id);
    const note = reply(team("kim"), start.id);
    expect(recipientsOf(note.id)).toEqual([
      { to: "sam@team.com", url: `${APP}/s/brave-otter?comment=${start.id}` },
      {
        to: "owner@team.com",
        url: `${APP}/decks/${deckId}?comment=${start.id}`,
      },
    ]);
  });

  it("names a member without a display name by their email", () => {
    expect(commentRecipients(db, thread(team("kim")).id, APP)?.who).toBe(
      "kim@team.com",
    );
  });

  it("names a guest by their email, marked when not verified", () => {
    const loose = thread(guest("Jan@x.com", false));
    expect(commentRecipients(db, loose.id, APP)?.who).toBe(
      "jan@x.com (not verified)",
    );
    const checked = thread(guest("Jan@x.com", true));
    expect(commentRecipients(db, checked.id, APP)?.who).toBe("jan@x.com");
  });

  it("never mails an unverified guest in the thread", () => {
    const start = thread(guest("jan@x.com", false));
    const note = reply(team("sam"), start.id);
    expect(recipientsOf(note.id)).toEqual([
      {
        to: "owner@team.com",
        url: `${APP}/decks/${deckId}?comment=${start.id}`,
      },
    ]);
  });

  it("mails a verified guest on the public link url", () => {
    const start = thread(guest("jan@x.com", true));
    const note = reply(team("owner"), start.id);
    expect(recipientsOf(note.id)).toEqual([
      { to: "jan@x.com", url: `${APP}/s/brave-otter?comment=${start.id}` },
    ]);
  });

  it("does not mail a verified guest who writes the reply", () => {
    const start = thread(guest("jan@x.com", true));
    const note = reply(guest("JAN@x.com", true), start.id);
    expect(recipientsOf(note.id)).toEqual([
      {
        to: "owner@team.com",
        url: `${APP}/decks/${deckId}?comment=${start.id}`,
      },
    ]);
  });

  it("drops a guest whose link was revoked", () => {
    const start = thread(guest("jan@x.com", true));
    const note = reply(team("owner"), start.id);
    revokeLink(db, linkId);
    expect(recipientsOf(note.id)).toEqual([]);
  });

  it.each([{ allowComments: false }, { verifyEmail: false }])(
    "drops a guest whose link has %o",
    (options) => {
      const start = thread(guest("jan@x.com", true));
      const note = reply(team("owner"), start.id);
      setLinkOptions(db, linkId, options);
      expect(recipientsOf(note.id)).toEqual([]);
    },
  );

  it("drops a guest whose link is gone", () => {
    const start = thread(guest("jan@x.com", true));
    const note = reply(team("owner"), start.id);
    db.update(comment)
      .set({ linkId: null })
      .where(eq(comment.id, start.id))
      .run();
    expect(recipientsOf(note.id)).toEqual([]);
  });

  it("does not count deleted notes as membership", () => {
    const start = thread(team("sam"));
    const kims = reply(team("kim"), start.id);
    const note = reply(team("owner"), start.id);
    deleteNote(db, team("kim"), deckId, kims.id);
    expect(recipientsOf(note.id)).toEqual([
      { to: "sam@team.com", url: `${APP}/decks/${deckId}?comment=${start.id}` },
    ]);
  });

  it("skips a teammate who lost access to the deck", () => {
    const start = thread(team("sam"));
    const note = reply(team("owner"), start.id);
    removeShare(db, deckId, "sam");
    expect(recipientsOf(note.id)).toEqual([]);
  });

  it("skips a former member", () => {
    const start = thread(team("sam"));
    const note = reply(team("owner"), start.id);
    db.delete(user).where(eq(user.id, "sam")).run();
    expect(recipientsOf(note.id)).toEqual([]);
  });

  it("returns null for a missing or deleted note", () => {
    const note = thread(team("sam"));
    expect(commentRecipients(db, "nope", APP)).toBeNull();
    db.update(comment)
      .set({ deletedAt: new Date() })
      .where(eq(comment.id, note.id))
      .run();
    expect(commentRecipients(db, note.id, APP)).toBeNull();
  });
});
