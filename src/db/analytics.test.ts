import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import {
  commentCounts,
  deckSummary,
  getSeenAt,
  listPeople,
  listVisits,
  markSeen,
  personKey,
  slideTimes,
  versionsInScope,
} from "./analytics";
import type { Db } from "./client";
import { addVersion, createDeck } from "./decks";
import { createLink } from "./links";
import {
  comment,
  deckVersion,
  downloadEvent,
  linkVisit,
  slideTime,
  user,
} from "./schema";
import { createTestDb } from "./test-db";
import { findVersionId } from "./visits";

let db: Db;
let deckId: string;
let linkId: string;

const pdf = {
  originalName: "a.pdf",
  kind: "pdf" as const,
  sizeBytes: 1,
  sha256: "x",
};
const at = (minutes: number) =>
  new Date(Date.UTC(2026, 11, 1) + minutes * 60_000);

beforeEach(() => {
  db = createTestDb();
  db.insert(user).values({ id: "me", name: "Me", email: "me@team.com" }).run();
  deckId = createDeck(db, {
    ownerId: "me",
    title: "Pitch",
    kind: "pdf",
    version: pdf,
  }).deck.id;
  addVersion(db, deckId, "me", pdf);
  linkId = createLink(db, deckId).id;
});

function visit(
  values: {
    email?: string;
    visitorId?: string;
    team?: boolean;
    minute?: number;
    deck?: string;
  } = {},
) {
  return db
    .insert(linkVisit)
    .values({
      linkId,
      deckId: values.deck ?? deckId,
      email: values.email ?? null,
      visitorId: values.visitorId ?? null,
      team: values.team ?? false,
      createdAt: at(values.minute ?? 0),
    })
    .returning()
    .get().id;
}

function time(
  visitId: string,
  version: number,
  key: string,
  ms: number,
  deck = deckId,
) {
  const versionId = findVersionId(db, deck, version) ?? "";
  const index = key === "" ? null : Number(key);
  db.insert(slideTime)
    .values({ visitId, versionId, slideKey: key, slideIndex: index, ms })
    .run();
}

function setSlideCount(version: number, count: number) {
  const id = findVersionId(db, deckId, version) ?? "";
  db.update(deckVersion)
    .set({ slideCount: count })
    .where(eq(deckVersion.id, id))
    .run();
}

describe("personKey", () => {
  it("prefers the email, then the browser id", () => {
    expect(personKey({ email: "jan@acme.com", visitorId: "b" })).toBe(
      "e:jan@acme.com",
    );
    expect(personKey({ email: null, visitorId: "b" })).toBe("v:b");
    expect(personKey({ email: null, visitorId: null })).toBe("old");
  });
});

describe("deckSummary", () => {
  it("counts visits, people and time for customers only", () => {
    const a = visit({ email: "jan@acme.com" });
    const b = visit({ email: "jan@acme.com", minute: 5 });
    const c = visit({ visitorId: "vid-1", minute: 6 });
    const t = visit({ email: "me@team.com", team: true, minute: 7 });
    time(a, 2, "0", 1000);
    time(b, 2, "1", 2000);
    time(c, 1, "0", 500);
    time(t, 2, "0", 9000);
    expect(deckSummary(db, deckId)).toMatchObject({
      visits: 3,
      people: 2,
      totalMs: 3500,
      lastVisitAt: at(6),
    });
  });

  it("counts visits by visit deck, not by link", () => {
    const other = createDeck(db, {
      ownerId: "me",
      title: "B",
      kind: "pdf",
      version: pdf,
    }).deck.id;
    visit({ email: "jan@acme.com", deck: other });
    expect(deckSummary(db, deckId).visits).toBe(0);
    expect(deckSummary(db, other).visits).toBe(1);
  });

  it("averages the seen share and leaves versions without a slide count out", () => {
    setSlideCount(2, 4);
    const a = visit({ email: "a@x.com" });
    const b = visit({ email: "b@x.com" });
    const c = visit({ email: "c@x.com" });
    time(a, 2, "0", 1000);
    time(a, 2, "1", 1000);
    time(b, 2, "0", 1000);
    time(c, 1, "0", 1000);
    expect(deckSummary(db, deckId).avgSeen).toBeCloseTo((0.5 + 0.25) / 2);
  });

  it("returns null average when nothing is known", () => {
    time(visit({ email: "a@x.com" }), 1, "0", 1000);
    expect(deckSummary(db, deckId).avgSeen).toBeNull();
  });

  it("returns zeros and an empty list for a deck without visits", () => {
    expect(deckSummary(db, deckId)).toEqual({
      visits: 0,
      people: 0,
      totalMs: 0,
      avgSeen: null,
      lastVisitAt: null,
    });
    expect(listPeople(db, deckId, null)).toEqual([]);
  });
});

describe("listPeople", () => {
  it("counts old unknown visits as one person", () => {
    visit();
    visit({ minute: 3 });
    const people = listPeople(db, deckId, null);
    expect(people).toHaveLength(1);
    expect(people[0]).toMatchObject({
      key: "old",
      label: "Unknown visitor (older visits)",
      visits: 2,
    });
  });

  it("numbers unknown visitors by first visit", () => {
    visit({ visitorId: "vid-b", minute: 1 });
    visit({ visitorId: "vid-a", minute: 2 });
    visit({ visitorId: "vid-b", minute: 9 });
    const labels = Object.fromEntries(
      listPeople(db, deckId, null).map((p) => [p.key, p.label]),
    );
    expect(labels).toEqual({
      "v:vid-b": "Unknown visitor 1",
      "v:vid-a": "Unknown visitor 2",
    });
  });

  it("works out the seen share on the newest version in scope", () => {
    setSlideCount(2, 8);
    const v = visit({ email: "jan@acme.com" });
    for (const key of ["0", "1", "2", "3", "4"]) time(v, 2, key, 1000);
    time(v, 1, "0", 1000);
    expect(listPeople(db, deckId, null)[0].seen).toEqual({
      slides: 5,
      total: 8,
      version: 2,
    });
  });

  it("never counts more slides seen than the version has", () => {
    setSlideCount(2, 2);
    const v = visit({ email: "jan@acme.com" });
    for (const key of ["0", "1", "2"]) time(v, 2, key, 1000);
    expect(listPeople(db, deckId, null)[0].seen.slides).toBe(2);
  });

  it("opens on the version the person saw", () => {
    addVersion(db, deckId, "me", pdf);
    time(visit({ email: "jan@acme.com" }), 2, "0", 1000);
    expect(listPeople(db, deckId, null)[0].seen.version).toBe(2);
  });

  it("lists customers by last visit and team people last", () => {
    visit({ email: "me@team.com", team: true, minute: 50 });
    visit({ email: "old@x.com", minute: 1 });
    visit({ email: "new@x.com", minute: 9 });
    expect(listPeople(db, deckId, null).map((p) => p.label)).toEqual([
      "new@x.com",
      "old@x.com",
      "me@team.com",
    ]);
  });

  it("marks people new after seenAt", () => {
    visit({ email: "old@x.com", minute: 1 });
    visit({ email: "new@x.com", minute: 9 });
    const people = listPeople(db, deckId, at(5));
    expect(people.map((p) => [p.label, p.isNew])).toEqual([
      ["new@x.com", true],
      ["old@x.com", false],
    ]);
  });

  it("never marks team people new", () => {
    visit({ email: "me@team.com", team: true });
    expect(listPeople(db, deckId, null)[0]).toMatchObject({
      team: true,
      isNew: false,
    });
  });
});

describe("versions and slide times", () => {
  it("lists versions in scope newest first with visit counts", () => {
    const a = visit({ email: "jan@acme.com" });
    const b = visit({ email: "jan@acme.com" });
    time(a, 1, "0", 1000);
    time(a, 2, "0", 1000);
    time(b, 2, "1", 1000);
    expect(versionsInScope(db, { deckId, person: "e:jan@acme.com" })).toEqual([
      { number: 2, visits: 2, current: true },
      { number: 1, visits: 1, current: false },
    ]);
    expect(versionsInScope(db, { deckId, visitId: b })).toEqual([
      { number: 2, visits: 1, current: true },
    ]);
  });

  it("keeps versions apart in slide times", () => {
    const v = visit({ email: "jan@acme.com" });
    time(v, 1, "0", 1000);
    time(v, 2, "0", 7000);
    time(v, 2, "1", 3000);
    expect(slideTimes(db, { deckId, visitId: v }, 1)).toEqual([
      { key: "0", index: 0, ms: 1000, comments: 0, threadId: null },
    ]);
    expect(slideTimes(db, { deckId, person: "e:jan@acme.com" }, 2)).toEqual([
      { key: "0", index: 0, ms: 7000, comments: 0, threadId: null },
      { key: "1", index: 1, ms: 3000, comments: 0, threadId: null },
    ]);
  });
});

describe("seen marker", () => {
  it("is null until the page is opened, then moves forward", () => {
    expect(getSeenAt(db, "me", deckId)).toBeNull();
    markSeen(db, "me", deckId, at(1));
    markSeen(db, "me", deckId, at(2));
    expect(getSeenAt(db, "me", deckId)).toEqual(at(2));
  });
});

function download(visitId: string) {
  const versionId = findVersionId(db, deckId, 2) ?? "";
  db.insert(downloadEvent).values({ visitId, deckId, versionId }).run();
}

describe("listVisits", () => {
  it("lists visits newest first with their labels", () => {
    visit({ minute: 0 });
    visit({ visitorId: "vid-a", minute: 1 });
    visit({ email: "jan@acme.com", minute: 2 });
    const { rows, more } = listVisits(db, deckId, at(1));
    expect(more).toBe(false);
    expect(rows.map((r) => [r.label, r.isNew])).toEqual([
      ["jan@acme.com", true],
      ["Unknown visitor 1", false],
      ["Unknown visitor (older visits)", false],
    ]);
  });

  it("says none for a visit without slide rows and whole for a key-less visit", () => {
    const none = visit({ minute: 1 });
    const whole = visit({ minute: 2 });
    const slides = visit({ minute: 3 });
    time(whole, 2, "", 4000);
    time(slides, 1, "0", 1000);
    time(slides, 2, "0", 1000);
    const byId = new Map(
      listVisits(db, deckId, null).rows.map((r) => [r.id, r]),
    );
    expect(byId.get(none)).toMatchObject({
      slideData: "none",
      seen: null,
      version: null,
      totalMs: 0,
    });
    expect(byId.get(whole)).toMatchObject({
      slideData: "whole",
      version: 2,
      totalMs: 4000,
    });
    expect(byId.get(slides)).toMatchObject({ slideData: "slides", version: 2 });
  });

  it("marks downloads on visits and people", () => {
    const a = visit({ email: "jan@acme.com", minute: 1 });
    visit({ email: "jan@acme.com", minute: 2 });
    visit({ email: "cfo@acme.com", minute: 3 });
    download(a);
    const visits = listVisits(db, deckId, null).rows;
    expect(visits.filter((r) => r.downloaded).map((r) => r.id)).toEqual([a]);
    const people = listPeople(db, deckId, null);
    expect(
      Object.fromEntries(people.map((p) => [p.key, p.downloaded])),
    ).toEqual({ "e:jan@acme.com": true, "e:cfo@acme.com": false });
  });

  it("stops at the limit and says there are more", () => {
    for (const minute of [1, 2, 3]) visit({ minute });
    const { rows, more } = listVisits(db, deckId, null, 2);
    expect(rows.map((r) => r.at)).toEqual([at(3), at(2)]);
    expect(more).toBe(true);
  });
});

function note(
  values: {
    email?: string | null;
    userId?: string;
    parentId?: string;
    visitId?: string;
    version?: number;
    slideKey?: string;
    minute?: number;
    resolved?: boolean;
    deleted?: boolean;
  } = {},
) {
  const version = values.version ?? 1;
  const slideKey = values.slideKey ?? "0";
  return db
    .insert(comment)
    .values({
      deckId,
      versionId: findVersionId(db, deckId, version) ?? "",
      slideKey,
      slideIndex: Number(slideKey),
      parentId: values.parentId ?? null,
      authorUserId: values.userId ?? null,
      authorEmail: values.userId ? null : (values.email ?? "jan@acme.com"),
      visitId: values.visitId ?? null,
      body: "hi",
      createdAt: at(values.minute ?? 0),
      resolvedAt: values.resolved ? at(1) : null,
      deletedAt: values.deleted ? at(1) : null,
    })
    .returning()
    .get().id;
}

describe("comment counts", () => {
  it("counts a person's threads and replies", () => {
    visit({ email: "jan@acme.com" });
    const t1 = note();
    note({ slideKey: "1" });
    note({ parentId: t1 });
    const people = listPeople(db, deckId, null);
    expect(people[0].comments).toBe(3);
    expect(commentCounts(db, deckId).byPerson.get("e:jan@acme.com")).toBe(3);
  });

  it("counts only the notes of a visit on its row", () => {
    const a = visit({ email: "jan@acme.com", minute: 1 });
    const b = visit({ email: "jan@acme.com", minute: 2 });
    note({ visitId: a });
    note({ visitId: a });
    note({ visitId: b });
    note();
    const rows = listVisits(db, deckId, null).rows;
    expect(rows.find((r) => r.id === a)?.comments).toBe(2);
    expect(rows.find((r) => r.id === b)?.comments).toBe(1);
  });

  it("ignores team notes", () => {
    visit({ email: "jan@acme.com" });
    note({ userId: "me" });
    expect(listPeople(db, deckId, null)[0].comments).toBe(0);
    expect(commentCounts(db, deckId).bySlide.size).toBe(0);
  });

  it("counts threads only per slide and points at the first one", () => {
    const first = note({ minute: 1 });
    note({ minute: 2 });
    note({ parentId: first, minute: 3 });
    note({ slideKey: "1", version: 2 });
    const { bySlide } = commentCounts(db, deckId);
    expect(bySlide.get("1:0")).toMatchObject({ count: 2, threadId: first });
    expect(bySlide.get("2:1")?.count).toBe(1);
  });

  it("gives a guest whose visits are all team no person row and no crash", () => {
    visit({ email: "jan@acme.com", team: true });
    note({ email: "other@acme.com" });
    const people = listPeople(db, deckId, null);
    expect(people.map((p) => p.key)).toEqual(["e:jan@acme.com"]);
    expect(people[0].comments).toBe(0);
  });

  it("still counts resolved threads", () => {
    visit({ email: "jan@acme.com" });
    note({ resolved: true });
    expect(listPeople(db, deckId, null)[0].comments).toBe(1);
    expect(commentCounts(db, deckId).bySlide.get("1:0")?.count).toBe(1);
  });

  it("shows a commented slide with no time recorded", () => {
    const v = visit({ email: "jan@acme.com" });
    time(v, 1, "0", 1000);
    const id = note({ slideKey: "3" });
    expect(slideTimes(db, { deckId }, 1)).toEqual([
      { key: "0", index: 0, ms: 1000, comments: 0, threadId: null },
      { key: "3", index: 3, ms: 0, comments: 1, threadId: id },
    ]);
    expect(slideTimes(db, { deckId, visitId: "none" }, 1)).toEqual([]);
  });

  it("matches a note email to a visit email in any case", () => {
    visit({ email: "jan@acme.com" });
    note({ email: "Jan@Acme.com" });
    const people = listPeople(db, deckId, null);
    expect(people).toHaveLength(1);
    expect(people[0].comments).toBe(1);
  });

  it("does not count deleted notes", () => {
    visit({ email: "jan@acme.com" });
    const t = note({ deleted: true });
    note({ parentId: t, deleted: true });
    expect(listPeople(db, deckId, null)[0].comments).toBe(0);
    expect(commentCounts(db, deckId).bySlide.size).toBe(0);
  });

  it("does not count replies under a deleted thread", () => {
    const v = visit({ email: "jan@acme.com" });
    const t = note({ deleted: true, visitId: v });
    note({ parentId: t, visitId: v });
    note({ visitId: v });
    expect(listPeople(db, deckId, null)[0].comments).toBe(1);
    expect(listVisits(db, deckId, null).rows[0].comments).toBe(1);
  });

  it("adds no slide rows to a version that does not report its slides", () => {
    const v = visit({ email: "jan@acme.com" });
    time(v, 1, "", 5000);
    note({ slideKey: "2", visitId: v });
    expect(slideTimes(db, { deckId }, 1)).toEqual([
      { key: "", index: null, ms: 5000, comments: 0, threadId: null },
    ]);
  });

  it("counts only the person's threads on a person-scoped slide list", () => {
    const own = note({ email: "jan@acme.com", slideKey: "1" });
    note({ email: "eva@acme.com", slideKey: "1" });
    note({ email: "eva@acme.com", slideKey: "2" });
    const rows = slideTimes(db, { deckId, person: "e:jan@acme.com" }, 1);
    expect(rows).toEqual([
      { key: "1", index: 1, ms: 0, comments: 1, threadId: own },
    ]);
  });

  it("counts only the visit's threads on a visit-scoped slide list", () => {
    const v = visit({ email: "jan@acme.com" });
    const own = note({ visitId: v, slideKey: "1" });
    note({ slideKey: "1" });
    const rows = slideTimes(db, { deckId, visitId: v }, 1);
    expect(rows).toEqual([
      { key: "1", index: 1, ms: 0, comments: 1, threadId: own },
    ]);
  });

  it("lists a version that has only comments in scope", () => {
    const v = visit({ email: "jan@acme.com" });
    time(v, 1, "0", 1000);
    note({ email: "jan@acme.com", version: 2 });
    note({ email: "eva@acme.com", version: 2 });
    expect(versionsInScope(db, { deckId, person: "e:jan@acme.com" })).toEqual([
      { number: 2, visits: 0, current: true },
      { number: 1, visits: 1, current: false },
    ]);
    expect(
      versionsInScope(db, { deckId, person: "e:nobody@acme.com" }),
    ).toEqual([]);
  });

  it("points a slide at its first open thread, else its first thread", () => {
    const resolved = note({ resolved: true, minute: 1 });
    const open = note({ minute: 2 });
    expect(commentCounts(db, deckId).bySlide.get("1:0")?.threadId).toBe(open);
    note({ slideKey: "5", resolved: true, minute: 1 });
    const only = note({ slideKey: "6", resolved: true, minute: 1 });
    note({ slideKey: "6", resolved: true, minute: 2 });
    expect(commentCounts(db, deckId).bySlide.get("1:6")?.threadId).toBe(only);
    expect(resolved).not.toBe(open);
  });
});
