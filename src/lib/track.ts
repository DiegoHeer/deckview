import type { Db } from "@/db/client";
import { findLinkByName, isLinkActive } from "@/db/links";
import {
  addSlideTime,
  findOpenVisit,
  findVersionId,
  visitTimeMs,
} from "@/db/visits";

// One report from the public viewer: time on one slide since the last one.
// slide "" = the deck does not report its slides (whole-deck time).
export type TrackEvent = {
  visit: string;
  version: number;
  slide: string;
  index?: number;
  count?: number;
  ms: number;
};

// A two-minute stretch plus one heartbeat of slack.
const MAX_MS = 150_000;
const CLOCK_SLACK_MS = 30_000;

const isInt = (value: unknown, min: number, max: number): value is number =>
  Number.isInteger(value) &&
  (value as number) >= min &&
  (value as number) <= max;

export function parseTrack(body: unknown): TrackEvent | null {
  if (typeof body !== "object" || body === null) return null;
  const b = body as Record<string, unknown>;
  const valid =
    typeof b.visit === "string" &&
    b.visit.length <= 64 &&
    isInt(b.version, 1, Number.MAX_SAFE_INTEGER) &&
    typeof b.slide === "string" &&
    b.slide.length <= 200 &&
    (b.index === undefined || isInt(b.index, 0, Number.MAX_SAFE_INTEGER)) &&
    (b.count === undefined || isInt(b.count, 1, 10_000)) &&
    isInt(b.ms, 1, MAX_MS);
  if (!valid) return null;
  const event: TrackEvent = {
    visit: b.visit as string,
    version: b.version as number,
    slide: b.slide as string,
    ms: b.ms as number,
  };
  if (b.index !== undefined) event.index = b.index as number;
  if (b.count !== undefined) event.count = b.count as number;
  return event;
}

// Public: anyone can post here, so it writes only for an open visit of this
// active link and a version of this link's deck.
export function recordTrack(
  db: Db,
  name: string,
  event: TrackEvent,
  now = Date.now(),
): boolean {
  const link = findLinkByName(db, name);
  if (!link?.deckId || !isLinkActive(link, now)) return false;
  const visit = findOpenVisit(db, event.visit, link.id, now);
  if (!visit) return false;
  // A visit cannot hold more slide time than has passed since it started.
  const elapsed = now - visit.createdAt.getTime() + CLOCK_SLACK_MS;
  if (visitTimeMs(db, visit.id) + event.ms > elapsed) return false;
  const versionId = findVersionId(db, link.deckId, event.version);
  if (!versionId) return false;
  addSlideTime(db, {
    visitId: event.visit,
    versionId,
    slideKey: event.slide,
    slideIndex: event.index ?? null,
    slideCount: event.count ?? null,
    ms: event.ms,
  });
  return true;
}
