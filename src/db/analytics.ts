import { and, asc, eq, isNotNull, isNull, max } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { Db } from "./client";
import {
  analyticsSeen,
  comment,
  deckVersion,
  downloadEvent,
  linkVisit,
  slideTime,
} from "./schema";

// Read side of public-link analytics. A deck has few visits, so each call
// loads the deck's visits and slide rows once and works in memory.

// person: a personKey; visitId: one visit; neither: all customer visits.
export type Scope = { deckId: string; person?: string; visitId?: string };

export type Seen = { slides: number; total: number | null; version: number };

export type Person = {
  key: string;
  label: string;
  email: string | null;
  team: boolean;
  visits: number;
  totalMs: number;
  firstSeen: Date;
  lastSeen: Date;
  seen: Seen;
  isNew: boolean;
  downloaded: boolean;
  comments: number;
};

export type VisitRow = {
  id: string;
  label: string;
  email: string | null;
  team: boolean;
  at: Date;
  totalMs: number;
  version: number | null;
  seen: Seen | null;
  slideData: "slides" | "whole" | "none";
  downloaded: boolean;
  userAgent: string | null;
  isNew: boolean;
  comments: number;
};

export type SlideTime = {
  key: string;
  index: number | null;
  ms: number;
  comments: number;
  threadId: string | null;
};

export const VISITS_LIMIT = 200;

type Visit = {
  id: string;
  email: string | null;
  visitorId: string | null;
  team: boolean;
  createdAt: Date;
  userAgent: string | null;
};

type SlideRow = {
  visitId: string;
  version: number;
  slideCount: number | null;
  key: string;
  index: number | null;
  ms: number;
};

export const OLD_VISITORS = "Unknown visitor (older visits)";

export function personKey(visit: {
  email: string | null;
  visitorId: string | null;
}): string {
  if (visit.email) return `e:${visit.email.toLowerCase()}`;
  if (visit.visitorId) return `v:${visit.visitorId}`;
  return "old";
}

export function deckSummary(
  db: Db,
  deckId: string,
): {
  visits: number;
  people: number;
  totalMs: number;
  avgSeen: number | null;
  lastVisitAt: Date | null;
} {
  const visits = deckVisits(db, deckId).filter((v) => !v.team);
  const rows = rowsOf(deckRows(db, deckId), visits);
  const shares = visits
    .map((v) => seenOf(rowsOf(rows, [v]), 0))
    .filter((seen) => seen.total !== null)
    .map((seen) => seen.slides / (seen.total as number));
  return {
    visits: visits.length,
    people: new Set(visits.map(personKey)).size,
    totalMs: sumMs(rows),
    avgSeen: shares.length ? sumOf(shares) / shares.length : null,
    lastVisitAt: visits.at(-1)?.createdAt ?? null,
  };
}

export function recentVisitTimes(
  db: Db,
  deckId: string,
  since: Date,
): { at: Date; team: boolean }[] {
  return deckVisits(db, deckId)
    .filter((v) => v.createdAt >= since)
    .map((v) => ({ at: v.createdAt, team: v.team }));
}

export function listPeople(
  db: Db,
  deckId: string,
  seenAt: Date | null,
): Person[] {
  const visits = deckVisits(db, deckId);
  const rows = deckRows(db, deckId);
  const current = currentNumber(db, deckId);
  const labels = personLabels(visits);
  const downloads = downloadedVisits(db, deckId);
  const counts = commentCounts(db, deckId);
  const groups = new Map<string, Visit[]>();
  for (const v of visits) {
    const key = personKey(v);
    groups.set(key, [...(groups.get(key) ?? []), v]);
  }
  const people = [...groups].map(([key, own]): Person => {
    const customer = own.filter((v) => !v.team);
    const ownRows = rowsOf(rows, own);
    return {
      key,
      label: labels.get(key) ?? OLD_VISITORS,
      email: own[0].email,
      team: customer.length === 0,
      visits: own.length,
      totalMs: sumMs(ownRows),
      firstSeen: own[0].createdAt,
      lastSeen: own[own.length - 1].createdAt,
      seen: seenOf(ownRows, current),
      isNew: customer.some((v) => isNewVisit(v, seenAt)),
      downloaded: own.some((v) => downloads.has(v.id)),
      comments: counts.byPerson.get(key) ?? 0,
    };
  });
  return people.sort(
    (a, b) =>
      Number(a.team) - Number(b.team) ||
      b.lastSeen.getTime() - a.lastSeen.getTime(),
  );
}

// Single visits, newest first, at most `limit` of them.
export function listVisits(
  db: Db,
  deckId: string,
  seenAt: Date | null,
  limit = VISITS_LIMIT,
): { rows: VisitRow[]; more: boolean } {
  const visits = deckVisits(db, deckId);
  const rows = deckRows(db, deckId);
  const labels = personLabels(visits);
  const downloads = downloadedVisits(db, deckId);
  const counts = commentCounts(db, deckId);
  const newest = visits.slice().reverse();
  return {
    more: newest.length > limit,
    rows: newest.slice(0, limit).map((v): VisitRow => {
      const own = rowsOf(rows, [v]);
      const seen = own.length ? seenOf(own, 0) : null;
      return {
        id: v.id,
        label: labels.get(personKey(v)) ?? OLD_VISITORS,
        email: v.email,
        team: v.team,
        at: v.createdAt,
        totalMs: sumMs(own),
        version: seen?.version ?? null,
        seen,
        slideData: slideDataOf(own),
        downloaded: downloads.has(v.id),
        userAgent: v.userAgent,
        isNew: !v.team && isNewVisit(v, seenAt),
        comments: counts.byVisit.get(v.id) ?? 0,
      };
    }),
  };
}

export function versionsInScope(
  db: Db,
  scope: Scope,
): { number: number; visits: number; current: boolean }[] {
  const rows = scopeRows(db, scope);
  const current = currentNumber(db, scope.deckId);
  const visitsBy = new Map<number, Set<string>>();
  for (const row of rows) {
    const set = visitsBy.get(row.version) ?? new Set();
    set.add(row.visitId);
    visitsBy.set(row.version, set);
  }
  for (const key of commentCounts(db, scope.deckId, scope).bySlide.keys()) {
    const number = Number(key.split(":")[0]);
    if (!visitsBy.has(number)) visitsBy.set(number, new Set());
  }
  return [...visitsBy]
    .map(([number, visits]) => ({
      number,
      visits: visits.size,
      current: number === current,
    }))
    .sort((a, b) => b.number - a.number);
}

export function slideTimes(
  db: Db,
  scope: Scope,
  versionNumber: number,
): SlideTime[] {
  const totals = new Map<string, SlideTime>();
  for (const row of scopeRows(db, scope)) {
    if (row.version !== versionNumber) continue;
    const slide = totals.get(row.key) ?? blankSlide(row.key, row.index);
    slide.ms += row.ms;
    slide.index ??= row.index;
    totals.set(row.key, slide);
  }
  if (reportsNoSlides(totals)) return [...totals.values()];
  const bySlide = commentCounts(db, scope.deckId, scope).bySlide;
  for (const [mapKey, found] of bySlide) {
    const [number, ...rest] = mapKey.split(":");
    if (Number(number) !== versionNumber) continue;
    const key = rest.join(":");
    const slide = totals.get(key) ?? blankSlide(key, found.index);
    slide.index ??= found.index;
    slide.comments = found.count;
    slide.threadId = found.threadId;
    totals.set(key, slide);
  }
  return [...totals.values()].sort(
    (a, b) =>
      (a.index ?? Number.MAX_SAFE_INTEGER) -
        (b.index ?? Number.MAX_SAFE_INTEGER) || a.key.localeCompare(b.key),
  );
}

// Whole-deck time only: there are no slide rows to hang a mark on.
function reportsNoSlides(totals: Map<string, SlideTime>): boolean {
  return totals.size > 0 && [...totals.keys()].every((key) => key === "");
}

function blankSlide(key: string, index: number | null): SlideTime {
  return { key, index, ms: 0, comments: 0, threadId: null };
}

// Live guest notes only (team notes have a user author). Slides count
// threads, people and visits count every note. Resolved threads count.
// A slide's threadId is its first open thread, else its first. `slideScope` narrows the slide counts to one person's or one visit's threads.
export function commentCounts(
  db: Db,
  deckId: string,
  slideScope: { person?: string; visitId?: string } = {},
): {
  byPerson: Map<string, number>;
  byVisit: Map<string, number>;
  bySlide: Map<
    string,
    { count: number; threadId: string; index: number | null }
  >;
} {
  const thread = alias(comment, "thread");
  const notes = db
    .select({
      id: comment.id,
      parentId: comment.parentId,
      email: comment.authorEmail,
      visitId: comment.visitId,
      resolved: comment.resolvedAt,
      slideKey: comment.slideKey,
      slideIndex: comment.slideIndex,
      version: deckVersion.number,
    })
    .from(comment)
    .innerJoin(deckVersion, eq(deckVersion.id, comment.versionId))
    .leftJoin(thread, eq(thread.id, comment.parentId))
    .where(
      and(
        eq(comment.deckId, deckId),
        isNull(thread.deletedAt),
        isNull(comment.authorUserId),
        isNotNull(comment.authorEmail),
        isNull(comment.deletedAt),
      ),
    )
    .orderBy(asc(comment.createdAt), asc(comment.id))
    .all();
  const byPerson = new Map<string, number>();
  const byVisit = new Map<string, number>();
  const bySlide = new Map<
    string,
    { count: number; threadId: string; index: number | null }
  >();
  const firstIsResolved = new Map<string, boolean>();
  for (const n of notes) {
    const person = personKey({ email: n.email, visitorId: null });
    byPerson.set(person, (byPerson.get(person) ?? 0) + 1);
    if (n.visitId) byVisit.set(n.visitId, (byVisit.get(n.visitId) ?? 0) + 1);
    if (n.parentId !== null || !inSlideScope(n, person, slideScope)) continue;
    const key = `${n.version}:${n.slideKey}`;
    const slide = bySlide.get(key);
    if (!slide) {
      bySlide.set(key, { count: 1, threadId: n.id, index: n.slideIndex });
      firstIsResolved.set(key, n.resolved !== null);
      continue;
    }
    slide.count += 1;
    if (firstIsResolved.get(key) && n.resolved === null) {
      slide.threadId = n.id;
      firstIsResolved.set(key, false);
    }
  }
  return { byPerson, byVisit, bySlide };
}

function inSlideScope(
  note: { visitId: string | null },
  person: string,
  scope: { person?: string; visitId?: string },
): boolean {
  if (scope.visitId) return note.visitId === scope.visitId;
  if (scope.person) return person === scope.person;
  return true;
}

export function versionSlideCount(
  db: Db,
  deckId: string,
  number: number,
): number | null {
  const row = db
    .select({ count: deckVersion.slideCount })
    .from(deckVersion)
    .where(and(eq(deckVersion.deckId, deckId), eq(deckVersion.number, number)))
    .get();
  return row?.count ?? null;
}

export function getSeenAt(db: Db, userId: string, deckId: string): Date | null {
  const row = db
    .select({ seenAt: analyticsSeen.seenAt })
    .from(analyticsSeen)
    .where(
      and(eq(analyticsSeen.userId, userId), eq(analyticsSeen.deckId, deckId)),
    )
    .get();
  return row?.seenAt ?? null;
}

export function markSeen(
  db: Db,
  userId: string,
  deckId: string,
  now = new Date(),
): void {
  db.insert(analyticsSeen)
    .values({ userId, deckId, seenAt: now })
    .onConflictDoUpdate({
      target: [analyticsSeen.userId, analyticsSeen.deckId],
      set: { seenAt: now },
    })
    .run();
}

function deckVisits(db: Db, deckId: string): Visit[] {
  return db
    .select({
      id: linkVisit.id,
      email: linkVisit.email,
      visitorId: linkVisit.visitorId,
      team: linkVisit.team,
      createdAt: linkVisit.createdAt,
      userAgent: linkVisit.userAgent,
    })
    .from(linkVisit)
    .where(eq(linkVisit.deckId, deckId))
    .orderBy(asc(linkVisit.createdAt))
    .all();
}

function deckRows(db: Db, deckId: string): SlideRow[] {
  return db
    .select({
      visitId: slideTime.visitId,
      version: deckVersion.number,
      slideCount: deckVersion.slideCount,
      key: slideTime.slideKey,
      index: slideTime.slideIndex,
      ms: slideTime.ms,
    })
    .from(slideTime)
    .innerJoin(deckVersion, eq(deckVersion.id, slideTime.versionId))
    .where(eq(deckVersion.deckId, deckId))
    .all();
}

function scopeRows(db: Db, scope: Scope): SlideRow[] {
  const visits = deckVisits(db, scope.deckId).filter((v) =>
    scope.visitId
      ? v.id === scope.visitId
      : scope.person
        ? personKey(v) === scope.person
        : !v.team,
  );
  return rowsOf(deckRows(db, scope.deckId), visits);
}

function currentNumber(db: Db, deckId: string): number {
  const row = db
    .select({ number: max(deckVersion.number) })
    .from(deckVersion)
    .where(eq(deckVersion.deckId, deckId))
    .get();
  return row?.number ?? 0;
}

// Slides seen in the newest version the rows touch; whole-deck time ("")
// is no slide. No rows: the fallback version, nothing seen.
function seenOf(rows: SlideRow[], fallbackVersion: number): Seen {
  if (rows.length === 0)
    return { slides: 0, total: null, version: fallbackVersion };
  const version = Math.max(...rows.map((r) => r.version));
  const inVersion = rows.filter((r) => r.version === version);
  const keys = new Set(
    inVersion.filter((r) => r.ms > 0 && r.key !== "").map((r) => r.key),
  );
  const total = inVersion[0].slideCount;
  const slides = total === null ? keys.size : Math.min(keys.size, total);
  return { slides, total, version };
}

// Email, "Unknown visitor <n>" numbered by first visit, or the old bucket.
function personLabels(visits: Visit[]): Map<string, string> {
  const labels = new Map<string, string>();
  let unknown = 0;
  for (const v of visits) {
    const key = personKey(v);
    if (labels.has(key)) continue;
    if (v.email) labels.set(key, v.email);
    else if (v.visitorId) labels.set(key, `Unknown visitor ${++unknown}`);
    else labels.set(key, OLD_VISITORS);
  }
  return labels;
}

function downloadedVisits(db: Db, deckId: string): Set<string> {
  const rows = db
    .select({ visitId: downloadEvent.visitId })
    .from(downloadEvent)
    .where(eq(downloadEvent.deckId, deckId))
    .all();
  return new Set(rows.flatMap((r) => (r.visitId ? [r.visitId] : [])));
}

function isNewVisit(visit: Visit, seenAt: Date | null): boolean {
  return !seenAt || visit.createdAt > seenAt;
}

function slideDataOf(rows: SlideRow[]): VisitRow["slideData"] {
  if (rows.length === 0) return "none";
  return rows.some((r) => r.key !== "") ? "slides" : "whole";
}

function rowsOf(rows: SlideRow[], visits: { id: string }[]): SlideRow[] {
  const ids = new Set(visits.map((v) => v.id));
  return rows.filter((r) => ids.has(r.visitId));
}

const sumOf = (values: number[]) => values.reduce((sum, n) => sum + n, 0);
const sumMs = (rows: SlideRow[]) => sumOf(rows.map((r) => r.ms));
