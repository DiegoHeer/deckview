import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "./client";
import { createDeck } from "./decks";
import { createLink } from "./links";
import { analyticsSeen, deckShare, linkVisit, user } from "./schema";
import { createTestDb } from "./test-db";

const BACKFILL = "drizzle/0010_analytics_backfill.sql";

let db: Db;
let deckId: string;

function runBackfill() {
  const sql = readFileSync(BACKFILL, "utf8").replaceAll(
    "--> statement-breakpoint",
    "",
  );
  db.$client.exec(sql);
}

function visitByEmail(email: string) {
  return db.select().from(linkVisit).where(eq(linkVisit.email, email)).get();
}

beforeEach(() => {
  db = createTestDb();
  db.insert(user)
    .values([
      { id: "me", name: "Me", email: "me@team.com" },
      { id: "up", name: "Up", email: "up@team.com" },
      { id: "viewer", name: "View", email: "view@team.com" },
    ])
    .run();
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
  db.insert(deckShare)
    .values([
      { deckId, userId: "up", access: "upload" },
      { deckId, userId: "viewer", access: "view" },
    ])
    .run();
  const link = createLink(db, deckId);
  db.insert(linkVisit)
    .values([
      { linkId: link.id, email: "ME@team.com", deckId: null, team: false },
      { linkId: link.id, email: "jan@acme.com", deckId: null, team: false },
    ])
    .run();
  db.delete(analyticsSeen).run();
  runBackfill();
});

describe("analytics backfill", () => {
  it("fills deckId from the link", () => {
    const rows = db.select().from(linkVisit).all();
    expect(rows.map((r) => r.deckId)).toEqual([deckId, deckId]);
  });

  it("marks visits by team emails as team, case-insensitive", () => {
    expect(visitByEmail("ME@team.com")?.team).toBe(true);
    expect(visitByEmail("jan@acme.com")?.team).toBe(false);
  });

  it("starts the new-views clock now for owner and upload users", () => {
    const rows = db.select().from(analyticsSeen).all();
    expect(rows.map((r) => r.userId).sort()).toEqual(["me", "up"]);
    for (const row of rows) {
      expect(Math.abs(row.seenAt.getTime() - Date.now())).toBeLessThan(5000);
    }
  });
});
