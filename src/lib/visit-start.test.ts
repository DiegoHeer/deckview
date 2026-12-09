import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { createDeck } from "@/db/decks";
import {
  createLink,
  findLinkByName,
  renameLink,
  setLinkOptions,
} from "@/db/links";
import { linkVisit, user } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { signGate } from "./link-gate";
import { beginVisit } from "./visit-start";

const S = "s".repeat(32);
const BROWSER = "6f9619ff-8b86-4011-b42d-00cf4fc964ff";
let db: Db;
let deckId: string;
let linkId: string;

beforeEach(() => {
  db = createTestDb();
  db.insert(user).values({ id: "me", name: "Me", email: "me@team.com" }).run();
  deckId = createDeck(db, {
    ownerId: "me",
    title: "Pitch",
    kind: "html",
    version: {
      originalName: "a.html",
      kind: "html",
      sizeBytes: 1,
      sha256: "x",
    },
  }).deck.id;
  linkId = createLink(db, deckId).id;
  renameLink(db, linkId, "kve-pitch");
});

const link = () => findLinkByName(db, "kve-pitch") ?? fail();
const visits = () => db.select().from(linkVisit).all();
const begin = (cookies: Parameters<typeof beginVisit>[3], name = "kve-pitch") =>
  beginVisit(db, S, name, cookies, "Firefox");

function fail(): never {
  throw new Error("unexpected");
}

function gated(email: string) {
  setLinkOptions(db, linkId, { requireEmail: true });
  return signGate(link(), S, email);
}

describe("beginVisit", () => {
  it("refuses a gated link without a passed gate", () => {
    setLinkOptions(db, linkId, { requireEmail: true });
    expect(begin({})).toEqual({ ok: false });
    expect(visits()).toEqual([]);
  });

  it("refuses an unknown link", () => {
    expect(begin({}, "nope-nope")).toEqual({ ok: false });
  });

  it("records the email from the gate cookie", () => {
    const result = begin({ gate: gated("jan@acme.com"), visitor: BROWSER });
    expect(result).toMatchObject({ ok: true, created: true });
    expect(visits()).toMatchObject([
      {
        email: "jan@acme.com",
        visitorId: BROWSER,
        deckId,
        userAgent: "Firefox",
      },
    ]);
  });

  it("marks the visit verified when the link verifies emails", () => {
    setLinkOptions(db, linkId, { requireEmail: true, verifyEmail: true });
    begin({ gate: signGate(link(), S, "jan@acme.com") });
    expect(visits()[0].emailVerified).toBe(true);
  });

  it("does not mark plain ask-for-email visits verified", () => {
    begin({ gate: gated("jan@acme.com") });
    expect(visits()[0].emailVerified).toBe(false);
  });

  it("gives a new browser id when the cookie holds no UUID", () => {
    const result = begin({ visitor: "not-a-uuid" });
    if (!result.ok) return fail();
    expect(result.visitorId).not.toBe("not-a-uuid");
    expect(result.visitorId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("reuses the visit from the visit cookie", () => {
    const first = begin({ visitor: BROWSER });
    if (!first.ok) return fail();
    const again = begin({ visitor: BROWSER, visit: first.visitId });
    expect(again).toMatchObject({ created: false, visitId: first.visitId });
    expect(visits()).toHaveLength(1);
  });

  it("starts a new visit when another email passed the gate", () => {
    const first = begin({ gate: gated("jan@acme.com"), visitor: BROWSER });
    if (!first.ok) return fail();
    const cookies = { gate: gated("cfo@acme.com"), visit: first.visitId };
    expect(begin({ ...cookies, visitor: BROWSER })).toMatchObject({
      created: true,
    });
    expect(visits().map((v) => v.email)).toEqual([
      "jan@acme.com",
      "cfo@acme.com",
    ]);
  });

  it("starts a new verified visit when verify is turned on for the same email", () => {
    const first = begin({ gate: gated("jan@acme.com"), visitor: BROWSER });
    if (!first.ok) return fail();
    setLinkOptions(db, linkId, { requireEmail: true, verifyEmail: true });
    const cookies = {
      gate: signGate(link(), S, "jan@acme.com"),
      visitor: BROWSER,
      visit: first.visitId,
    };
    const again = begin(cookies);
    expect(again).toMatchObject({ created: true });
    expect(visits().map((v) => v.emailVerified)).toEqual([false, true]);
  });

  it("starts a new visit when the visit cookie is from another link", () => {
    const other = createLink(db, deckId);
    const first = beginVisit(db, S, other.name, { visitor: BROWSER }, null);
    if (!first.ok) return fail();
    const here = begin({ visitor: BROWSER, visit: first.visitId });
    expect(here).toMatchObject({ ok: true, created: true });
    expect(visits()).toHaveLength(2);
  });

  it("asks for the opened alert only for a new browser and not for the team", () => {
    const first = begin({ visitor: BROWSER });
    expect(first).toMatchObject({ notify: { linkId, viewerEmail: null } });
    expect(begin({ visitor: BROWSER })).toMatchObject({ notify: null });
    const team = begin({ gate: gated("me@team.com") });
    expect(team).toMatchObject({ ok: true, created: true, notify: null });
  });
});
