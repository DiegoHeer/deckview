import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { listThreads } from "@/db/comments";
import { addVersion, createDeck, deckAccess } from "@/db/decks";
import {
  createLink,
  findLinkByName,
  renameLink,
  revokeLink,
  setLinkOptions,
} from "@/db/links";
import { comment, user } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { startVisit } from "@/db/visits";
import { signGate } from "@/lib/link-gate";
import { writerColour } from "./colours";
import {
  changeGuestComment,
  type GuestCookies,
  guestAccess,
  guestContext,
  loadGuestComments,
} from "./guest";
import type { CommentChange } from "./service";

const S = "s".repeat(32);
const NOW = Date.UTC(2026, 11, 8);
const B1 = "6f9619ff-8b86-4011-b42d-00cf4fc964ff";
const B2 = "7a0bc2d1-1c2d-4e3f-8a9b-0c1d2e3f4a5b";
const spot = { slideKey: "1", slideIndex: 0, x: 0.1, y: 0.2 };

let db: Db;
let deckId: string;
let v1: string;
let linkId: string;

const link = () => findLinkByName(db, "kve-pitch") ?? fail();
const gate = (email: string | null) => signGate(link(), S, email);
const jan = (visitor = B1): GuestCookies => ({
  gate: gate("jan@x.com"),
  visitor,
});
const context = (cookies: GuestCookies, name = "kve-pitch") =>
  guestContext(db, S, name, cookies, NOW);
const reason = (cookies: GuestCookies) => {
  const result = context(cookies);
  return result.ok ? "ok" : result.reason;
};
const load = (cookies: GuestCookies, version = 2) =>
  loadGuestComments(db, S, "kve-pitch", cookies, version, NOW);
const change = (cookies: GuestCookies, c: CommentChange, version = 2) =>
  changeGuestComment(db, S, "kve-pitch", cookies, version, c, NOW);
const newThread = (version = 2, body = "Is VAT included?"): CommentChange => ({
  kind: "thread",
  version,
  spot,
  body,
});
const rows = () => db.select().from(comment).all();
const owner = () =>
  ({
    kind: "user",
    userId: "owner",
    access: deckAccess(db, deckId, "owner"),
  }) as const;

function fail(): never {
  throw new Error("unexpected");
}

function noteIdOf(result: ReturnType<typeof change>): string {
  if (!result.ok || !result.noteId) throw new Error(JSON.stringify(result));
  return result.noteId;
}

beforeEach(() => {
  db = createTestDb();
  db.insert(user)
    .values({ id: "owner", name: "Olga", email: "owner@example.com" })
    .run();
  const pdf = {
    originalName: "a.pdf",
    kind: "pdf" as const,
    sizeBytes: 1,
    sha256: "x",
  };
  const created = createDeck(db, {
    ownerId: "owner",
    title: "Pitch",
    kind: "pdf",
    version: pdf,
  });
  deckId = created.deck.id;
  v1 = created.version.id;
  addVersion(db, deckId, "owner", pdf);
  linkId = createLink(db, deckId).id;
  renameLink(db, linkId, "kve-pitch");
  setLinkOptions(db, linkId, { requireEmail: true, allowComments: true });
});

describe("guestContext", () => {
  it("builds the guest from the link row and the cookies", () => {
    expect(context(jan())).toEqual({
      ok: true,
      actor: {
        kind: "guest",
        email: "jan@x.com",
        verified: false,
        visitorId: B1,
        linkId,
      },
      deckId,
      versions: "current",
      visitId: null,
    });
    setLinkOptions(db, linkId, { allowOldVersions: true });
    expect(context(jan())).toMatchObject({ versions: "all" });
  });

  it("is inactive for an unknown, revoked or expired link", () => {
    expect(context(jan(), "nope")).toEqual({ ok: false, reason: "inactive" });
    setLinkOptions(db, linkId, { expiresAt: new Date(NOW - 1) });
    expect(reason(jan())).toBe("inactive");
    setLinkOptions(db, linkId, { expiresAt: null });
    revokeLink(db, linkId);
    expect(reason(jan())).toBe("inactive");
  });

  it("is off without Allow comments or without Ask for email", () => {
    const cookies = jan();
    setLinkOptions(db, linkId, { allowComments: false });
    expect(reason(cookies)).toBe("off");
    setLinkOptions(db, linkId, { allowComments: true, requireEmail: false });
    expect(reason(cookies)).toBe("off");
  });

  it("asks for the gate again without a cookie, an email or a valid HMAC", () => {
    expect(reason({ visitor: B1 })).toBe("regate");
    expect(reason({ gate: gate(null), visitor: B1 })).toBe("regate");
    expect(reason({ gate: `${gate("jan@x.com")}x`, visitor: B1 })).toBe(
      "regate",
    );
  });

  it("asks for the gate again when verify was turned on after the gate", () => {
    const old = jan();
    setLinkOptions(db, linkId, { verifyEmail: true });
    expect(reason(old)).toBe("regate");
  });

  it("needs a dv_vid cookie that looks like one", () => {
    expect(reason({ gate: gate("jan@x.com") })).toBe("no_cookie");
    expect(reason(jan("not-a-uuid"))).toBe("no_cookie");
  });

  it("marks the guest verified on a link that verifies the email", () => {
    setLinkOptions(db, linkId, { verifyEmail: true });
    const result = context(jan());
    expect(result.ok && result.actor.verified).toBe(true);
  });

  it("takes the visit only when it belongs to this link", () => {
    const visit = (forLink: string) =>
      startVisit(
        db,
        {
          linkId: forLink,
          deckId,
          email: "jan@x.com",
          emailVerified: false,
          visitorId: B1,
          userAgent: null,
        },
        new Date(NOW),
      ).visitId;
    const own = visit(linkId);
    const other = visit(createLink(db, deckId).id);
    expect(context({ ...jan(), visit: own })).toMatchObject({ visitId: own });
    expect(context({ ...jan(), visit: other })).toMatchObject({
      visitId: null,
    });
  });
});

describe("guestAccess", () => {
  it("is null when the link does not allow comments or ask for email", () => {
    const g = { email: "jan@x.com" };
    expect(guestAccess({ ...link(), allowComments: false }, g)).toBeNull();
    expect(guestAccess({ ...link(), requireEmail: false }, g)).toBeNull();
  });

  it("asks for the gate again without an email in the cookie", () => {
    const regate = { mode: "regate", link: "kve-pitch" };
    expect(guestAccess(link(), { email: null })).toEqual(regate);
    expect(guestAccess(link(), null)).toEqual(regate);
  });

  it("names the guest and whether the email is verified", () => {
    const g = { email: "jan@x.com" };
    expect(guestAccess(link(), g)).toEqual({
      mode: "guest",
      link: "kve-pitch",
      email: "jan@x.com",
      verified: false,
      colour: writerColour({ email: "jan@x.com" }),
    });
    expect(guestAccess({ ...link(), verifyEmail: true }, g)).toMatchObject({
      verified: true,
    });
  });
});

describe("guest comments", () => {
  it("writes the identity from the cookies, never from the change", () => {
    const forged: CommentChange = Object.assign(newThread(), {
      email: "boss@team.com",
      linkId: "other",
      visitorId: B2,
      visitId: "other",
    });
    noteIdOf(change(jan(), forged));
    expect(rows()[0]).toMatchObject({
      authorUserId: null,
      authorEmail: "jan@x.com",
      authorVisitorId: B1,
      authorVerified: false,
      linkId,
      visitId: null,
    });
  });

  it.each([
    ["revoked", () => revokeLink(db, linkId)],
    [
      "expired",
      () => setLinkOptions(db, linkId, { expiresAt: new Date(NOW - 1) }),
    ],
  ])("refuses and writes nothing once the link is %s", (_, endLink) => {
    const cookies = jan();
    const threadId = noteIdOf(change(cookies, newThread()));
    endLink();
    const inactive = { ok: false, error: "This link is not active." };
    expect(change(cookies, newThread())).toEqual(inactive);
    expect(change(cookies, { kind: "reply", threadId, body: "Re" })).toEqual(
      inactive,
    );
    expect(load(cookies)).toEqual(inactive);
    expect(rows()).toHaveLength(1);
  });

  it("refuses once comments are off and keeps the threads for the team", () => {
    const cookies = jan();
    const threadId = noteIdOf(change(cookies, newThread()));
    setLinkOptions(db, linkId, { allowComments: false });
    const off = { ok: false, error: "Comments are off for this link." };
    expect(load(cookies)).toEqual(off);
    expect(change(cookies, { kind: "reply", threadId, body: "Re" })).toEqual(
      off,
    );
    expect(change(cookies, { kind: "delete", noteId: threadId })).toEqual(off);
    const team = listThreads(db, owner(), deckId, rows()[0].versionId);
    expect(team.map((t) => [t.body, t.replies.length])).toEqual([
      ["Is VAT included?", 0],
    ]);
  });

  it("lists a v1 thread under older on a current-only link, and allows a reply", () => {
    setLinkOptions(db, linkId, { allowOldVersions: true });
    const cookies = jan();
    const threadId = noteIdOf(change(cookies, newThread(1), 1));
    setLinkOptions(db, linkId, { allowOldVersions: false });

    const view = load(cookies);
    expect(view.ok && view.view.threads).toEqual([]);
    expect(view.ok && view.view.older.map((t) => t.id)).toEqual([threadId]);
    const reply = change(cookies, { kind: "reply", threadId, body: "Re" });
    expect(reply.ok && reply.view.older[0].replies[0].body).toBe("Re");
    expect(rows().find((r) => r.parentId === threadId)?.versionId).toBe(v1);
  });

  it("refuses an old version on a current-only link", () => {
    const gone = { ok: false, error: "This comment is gone." };
    expect(load(jan(), 1)).toEqual(gone);
    expect(change(jan(), newThread(1), 1)).toEqual(gone);
    expect(rows()).toEqual([]);
    setLinkOptions(db, linkId, { allowOldVersions: true });
    const view = load(jan(), 1);
    expect(view.ok && view.view.older).toEqual([]);
  });

  it("asks for the gate again with a cookie from before the email was signed", () => {
    const cookies = { gate: gate(null), visitor: B1 };
    const regate = { ok: false, error: "Enter your email again to comment." };
    expect(change(cookies, newThread())).toEqual(regate);
    expect(load(cookies)).toEqual(regate);
    expect(rows()).toEqual([]);
  });

  it("needs cookies to load or comment", () => {
    const cookies = { gate: gate("jan@x.com") };
    const blocked = { ok: false, error: "Comments need cookies." };
    expect(load(cookies)).toEqual(blocked);
    expect(change(cookies, newThread())).toEqual(blocked);
    expect(rows()).toEqual([]);
  });

  it("keeps an unverified guest's threads in their browser", () => {
    noteIdOf(change(jan(B1), newThread()));
    const other = load(jan(B2));
    expect(other.ok && other.view.threads).toEqual([]);
  });

  it("shows a verified guest's threads in another browser", () => {
    setLinkOptions(db, linkId, { verifyEmail: true });
    noteIdOf(change(jan(B1), newThread()));
    const other = load(jan(B2));
    expect(other.ok && other.view.threads.map((t) => t.body)).toEqual([
      "Is VAT included?",
    ]);
  });

  it("stores the visit of this link on the note", () => {
    const { visitId } = startVisit(
      db,
      {
        linkId,
        deckId,
        email: "jan@x.com",
        emailVerified: false,
        visitorId: B1,
        userAgent: null,
      },
      new Date(NOW),
    );
    noteIdOf(change({ ...jan(), visit: visitId }, newThread()));
    expect(rows()[0].visitId).toBe(visitId);
  });
});
