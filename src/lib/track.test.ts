import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { addVersion, createDeck } from "@/db/decks";
import { createLink, revokeLink } from "@/db/links";
import { deckVersion, slideTime, user } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { startVisit, VISIT_TTL_MS } from "@/db/visits";
import { parseTrack, recordTrack, type TrackEvent } from "./track";

const NOW = Date.UTC(2026, 11, 8, 10);
let db: Db;
let deckId: string;
let linkId: string;
let linkName: string;
let visit: string;

function newDeck() {
  return createDeck(db, {
    ownerId: "me",
    title: "Pitch",
    kind: "pdf",
    version: {
      originalName: "a.pdf",
      kind: "pdf",
      sizeBytes: 1,
      sha256: "x",
    },
  }).deck.id;
}

function newVisit(link = linkId) {
  return startVisit(
    db,
    {
      linkId: link,
      deckId,
      email: null,
      emailVerified: false,
      visitorId: "b1",
      userAgent: null,
    },
    new Date(NOW),
  ).visitId;
}

beforeEach(() => {
  db = createTestDb();
  db.insert(user).values({ id: "me", name: "Me", email: "me@team.com" }).run();
  deckId = newDeck();
  const link = createLink(db, deckId);
  linkId = link.id;
  linkName = link.name;
  visit = newVisit();
});

const event = (over: Partial<TrackEvent> = {}): TrackEvent => ({
  visit,
  version: 1,
  slide: "0",
  index: 0,
  ms: 1000,
  ...over,
});
const track = (e: TrackEvent, now = NOW + 1000, name = linkName) =>
  recordTrack(db, name, e, now);
const rows = () => db.select().from(slideTime).all();

describe("parseTrack", () => {
  it("parses a full event", () => {
    const full = {
      visit: "v",
      version: 2,
      slide: "3",
      index: 3,
      count: 8,
      ms: 500,
    };
    expect(parseTrack(full)).toEqual(full);
  });

  it("rejects ms above 150000, zero, or fractions", () => {
    const base = { visit: "v", version: 1, slide: "0" };
    expect(parseTrack({ ...base, ms: 150_001 })).toBeNull();
    expect(parseTrack({ ...base, ms: 0 })).toBeNull();
    expect(parseTrack({ ...base, ms: 1.5 })).toBeNull();
    expect(parseTrack({ ...base, ms: 150_000 })).not.toBeNull();
  });

  it("rejects a slide key over 200 chars", () => {
    const e = { visit: "v", version: 1, slide: "x".repeat(201), ms: 1 };
    expect(parseTrack(e)).toBeNull();
  });

  it("accepts an empty slide key", () => {
    expect(parseTrack({ visit: "v", version: 1, slide: "", ms: 1 })).toEqual({
      visit: "v",
      version: 1,
      slide: "",
      ms: 1,
    });
  });

  it("rejects bodies that are not events", () => {
    expect(parseTrack(null)).toBeNull();
    expect(parseTrack("x")).toBeNull();
    expect(parseTrack({ visit: 1, version: 1, slide: "", ms: 1 })).toBeNull();
    expect(
      parseTrack({ visit: "v", version: 1, slide: "", ms: 1, count: 0 }),
    ).toBeNull();
  });
});

describe("recordTrack", () => {
  it("adds time to the same slide in the same visit and version", () => {
    expect(track(event())).toBe(true);
    expect(track(event())).toBe(true);
    expect(rows()).toMatchObject([{ slideKey: "0", slideIndex: 0, ms: 2000 }]);
  });

  it("keeps versions apart", () => {
    addVersion(db, deckId, "me", {
      originalName: "b.pdf",
      kind: "pdf",
      sizeBytes: 1,
      sha256: "y",
    });
    track(event({ version: 1 }));
    track(event({ version: 2 }));
    expect(rows()).toHaveLength(2);
  });

  it("writes nothing for a visit of another link", () => {
    const other = createLink(db, deckId);
    expect(track(event({ visit: newVisit(other.id) }))).toBe(false);
    expect(rows()).toEqual([]);
  });

  it("writes nothing for an unknown visit", () => {
    expect(track(event({ visit: "forged" }))).toBe(false);
  });

  it("writes nothing for an expired visit", () => {
    expect(track(event(), NOW + VISIT_TTL_MS + 1)).toBe(false);
    expect(rows()).toEqual([]);
  });

  it("writes nothing for a version of another deck", () => {
    newDeck();
    expect(track(event({ version: 2 }))).toBe(false);
    expect(rows()).toEqual([]);
  });

  it("refuses more time than has passed since the visit started", () => {
    const later = NOW + 40_000;
    expect(track(event({ ms: 60_000 }), later)).toBe(true);
    expect(track(event({ ms: 20_000 }), later)).toBe(false);
    expect(rows()).toMatchObject([{ ms: 60_000 }]);
  });

  it("writes nothing for a revoked link", () => {
    revokeLink(db, linkId);
    expect(track(event())).toBe(false);
  });

  it("keeps the largest slide count on the version", () => {
    track(event({ count: 8 }));
    track(event({ count: 5 }));
    const version = db
      .select()
      .from(deckVersion)
      .where(eq(deckVersion.deckId, deckId))
      .get();
    expect(version?.slideCount).toBe(8);
  });
});
