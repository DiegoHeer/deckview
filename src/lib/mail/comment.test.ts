import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import * as client from "@/db/client";
import { insertReply, insertThread } from "@/db/comments";
import { createDeck, deckAccess } from "@/db/decks";
import { createLink } from "@/db/links";
import { emailOutbox, user } from "@/db/schema";
import { setShare } from "@/db/shares";
import { createTestDb } from "@/db/test-db";
import { notifyComment, queueComment } from "./index";

const MIN = 60_000;
const now = new Date("2026-12-08T12:00:00Z");
const at = (ms: number) => new Date(now.getTime() + ms);
const spot = { slideKey: "1", slideIndex: 0, x: 0.1, y: 0.2, w: null, h: null };

vi.mock("./templates/comment", async (original) => {
  const actual = await original<typeof import("./templates/comment")>();
  return {
    commentEmail: (input: Parameters<typeof actual.commentEmail>[0]) => {
      render.calls++;
      if (render.calls === render.failOn) throw new Error("render failed");
      return actual.commentEmail(input);
    },
  };
});

const render = { calls: 0, failOn: 0 };

let db: Db;
let deckId: string;
let versionId: string;

const sam = () =>
  ({
    kind: "user",
    userId: "sam",
    access: deckAccess(db, deckId, "sam"),
  }) as const;

function post(when: Date) {
  return insertThread(db, sam(), deckId, versionId, spot, "Hello", {}, when).id;
}

const kim = () =>
  ({
    kind: "user",
    userId: "kim",
    access: deckAccess(db, deckId, "kim"),
  }) as const;

const rows = () => db.select().from(emailOutbox).all();

beforeEach(() => {
  render.calls = 0;
  render.failOn = 0;
  db = createTestDb();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("SMTP_HOST", "mail.example.com");
  vi.stubEnv("SMTP_FROM", "dv@example.com");
  vi.stubEnv("APP_URL", "http://localhost:3917");
  vi.stubEnv("AUTH_SECRET", "x".repeat(32));
  vi.stubEnv("OIDC_ISSUER", "http://localhost:8917/default");
  vi.stubEnv("OIDC_CLIENT_ID", "deckview");
  vi.stubEnv("OIDC_CLIENT_SECRET", "secret");
  db.insert(user)
    .values({ id: "owner", name: "Olga", email: "owner@example.com" })
    .run();
  db.insert(user)
    .values({ id: "sam", name: "Sam", email: "sam@example.com" })
    .run();
  const created = createDeck(db, {
    ownerId: "owner",
    title: "Pitch",
    kind: "html",
    version: {
      originalName: "a.html",
      kind: "html",
      sizeBytes: 1,
      sha256: "x",
    },
  });
  deckId = created.deck.id;
  versionId = created.version.id;
  db.insert(user)
    .values({ id: "kim", name: "Kim", email: "kim@example.com" })
    .run();
  setShare(db, deckId, "sam", "view");
  setShare(db, deckId, "kim", "view");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("queueComment", () => {
  it("queues one email to the deck owner", () => {
    expect(queueComment(db, post(now), now)).toBe(1);
    expect(rows()[0]).toMatchObject({
      kind: "comment",
      to: "owner@example.com",
      refKey: `${deckId}:owner@example.com`,
    });
  });

  it("sends one email per person every 15 minutes", () => {
    queueComment(db, post(now), now);
    expect(queueComment(db, post(at(5 * MIN)), at(5 * MIN))).toBe(0);
    expect(rows()).toHaveLength(1);
  });

  it("sends again after 16 minutes", () => {
    queueComment(db, post(now), now);
    expect(queueComment(db, post(at(16 * MIN)), at(16 * MIN))).toBe(1);
    expect(rows()).toHaveLength(2);
  });

  it("queues nothing while SMTP is off", () => {
    vi.stubEnv("SMTP_HOST", "");
    expect(queueComment(db, post(now), now)).toBe(0);
    expect(rows()).toHaveLength(0);
  });

  it("counts the rows written when one recipient fails", () => {
    const start = post(now);
    const note = insertReply(db, kim(), deckId, start, "Me too", {}, now).id;
    render.failOn = 2;
    expect(queueComment(db, note, now)).toBe(1);
    expect(rows()).toHaveLength(1);
  });

  it("returns 0 for an unknown note without throwing", () => {
    expect(queueComment(db, "nope", now)).toBe(0);
  });

  it("returns 0 when the database fails", () => {
    const id = post(now);
    vi.spyOn(db, "select").mockImplementation(() => {
      throw new Error("db down");
    });
    expect(queueComment(db, id, now)).toBe(0);
  });
});

describe("who wrote it", () => {
  function guestPost(verified: boolean) {
    const actor = {
      kind: "guest",
      email: "jan@x.com",
      verified,
      visitorId: "v1",
      linkId: createLink(db, deckId).id,
    } as const;
    return insertThread(db, actor, deckId, versionId, spot, "Hi", {}, now).id;
  }

  it("marks an unverified guest's email as not verified", () => {
    queueComment(db, guestPost(false), now);
    expect(rows()[0].text).toContain("jan@x.com (not verified) wrote");
  });

  it("leaves a verified guest's email as it is", () => {
    queueComment(db, guestPost(true), now);
    expect(rows()[0].text).toContain("jan@x.com wrote");
    expect(rows()[0].text).not.toContain("not verified");
  });
});

describe("notifyComment", () => {
  it("does not throw for a bad note id", () => {
    vi.spyOn(client, "getDb").mockReturnValue(db);
    expect(() => notifyComment("nope")).not.toThrow();
    expect(rows()).toHaveLength(0);
  });

  it("does not throw when the database fails", () => {
    vi.spyOn(client, "getDb").mockImplementation(() => {
      throw new Error("db down");
    });
    expect(() => notifyComment("nope")).not.toThrow();
  });
});
