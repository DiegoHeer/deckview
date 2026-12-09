import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "./client";
import { createDeck } from "./decks";
import { createLink } from "./links";
import { downloadEvent, user } from "./schema";
import { createTestDb } from "./test-db";
import {
  findOpenVisit,
  recordDownload,
  startVisit,
  VISIT_TTL_MS,
} from "./visits";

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
});

const visit = (
  email: string | null,
  visitorId = "b1",
  link = linkId,
  now = new Date(),
) =>
  startVisit(
    db,
    {
      linkId: link,
      deckId,
      email,
      emailVerified: false,
      visitorId,
      userAgent: null,
    },
    now,
  );

describe("startVisit", () => {
  it("marks a visit by a team email as team", () => {
    expect(visit("ME@Team.com").team).toBe(true);
  });

  it("is not team for an outside email or no email", () => {
    expect(visit("jan@acme.com").team).toBe(false);
    expect(visit(null).team).toBe(false);
  });

  it("knows the first visit of a browser on a link", () => {
    expect(visit(null).firstForVisitor).toBe(true);
    expect(visit(null).firstForVisitor).toBe(false);
    const other = createLink(db, deckId).id;
    expect(visit(null, "b1", other).firstForVisitor).toBe(true);
  });
});

describe("findOpenVisit", () => {
  it("finds an open visit only on its own link and within 12 hours", () => {
    const created = new Date("2026-12-08T10:00:00Z");
    const { visitId } = visit(null, "b1", linkId, created);
    const other = createLink(db, deckId).id;
    const at = created.getTime();
    expect(findOpenVisit(db, visitId, linkId, at + 1000)?.id).toBe(visitId);
    expect(findOpenVisit(db, visitId, other, at + 1000)).toBeUndefined();
    expect(
      findOpenVisit(db, visitId, linkId, at + VISIT_TTL_MS + 1),
    ).toBeUndefined();
  });
});

describe("recordDownload", () => {
  it("records a download with or without a visit", () => {
    const { visitId } = visit(null);
    recordDownload(db, { visitId, deckId, versionNumber: 1 });
    recordDownload(db, { visitId: null, deckId, versionNumber: 1 });
    const rows = db.select().from(downloadEvent).all();
    expect(rows.map((r) => r.visitId)).toEqual([visitId, null]);
    expect(rows.every((r) => r.deckId === deckId)).toBe(true);
  });

  it("ignores an unknown version number", () => {
    recordDownload(db, { visitId: null, deckId, versionNumber: 9 });
    expect(db.select().from(downloadEvent).all()).toEqual([]);
  });
});
