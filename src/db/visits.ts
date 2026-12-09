import { and, eq, sql } from "drizzle-orm";
import type { Db } from "./client";
import {
  deckVersion,
  downloadEvent,
  type LinkVisit,
  linkVisit,
  slideTime,
  user,
} from "./schema";

// A visit takes slide reports and downloads for this long after it starts.
export const VISIT_TTL_MS = 12 * 3600_000;

type NewVisit = {
  linkId: string;
  deckId: string;
  email: string | null;
  emailVerified: boolean;
  visitorId: string;
  userAgent: string | null;
};

export function startVisit(
  db: Db,
  input: NewVisit,
  now = new Date(),
): { visitId: string; team: boolean; firstForVisitor: boolean } {
  return db.transaction((tx) => {
    const team = input.email !== null && isTeamEmail(tx, input.email);
    const firstForVisitor = !tx
      .select({ id: linkVisit.id })
      .from(linkVisit)
      .where(
        and(
          eq(linkVisit.linkId, input.linkId),
          eq(linkVisit.visitorId, input.visitorId),
        ),
      )
      .get();
    const row = tx
      .insert(linkVisit)
      .values({ ...input, team, createdAt: now })
      .returning({ id: linkVisit.id })
      .get();
    return { visitId: row.id, team, firstForVisitor };
  });
}

export function findOpenVisit(
  db: Db,
  visitId: string,
  linkId: string,
  now = Date.now(),
): LinkVisit | undefined {
  const visit = db
    .select()
    .from(linkVisit)
    .where(and(eq(linkVisit.id, visitId), eq(linkVisit.linkId, linkId)))
    .get();
  if (!visit || now - visit.createdAt.getTime() > VISIT_TTL_MS) return;
  return visit;
}

type SlideTimePart = {
  visitId: string;
  versionId: string;
  slideKey: string;
  slideIndex: number | null;
  slideCount: number | null;
  ms: number;
};

export function addSlideTime(db: Db, part: SlideTimePart): void {
  db.transaction((tx) => {
    const { visitId, versionId, slideKey, slideIndex, ms } = part;
    tx.insert(slideTime)
      .values({ visitId, versionId, slideKey, slideIndex, ms })
      .onConflictDoUpdate({
        target: [slideTime.visitId, slideTime.versionId, slideTime.slideKey],
        set: { ms: sql`${slideTime.ms} + ${ms}`, updatedAt: new Date() },
      })
      .run();
    if (part.slideCount === null) return;
    tx.update(deckVersion)
      .set({
        slideCount: sql`max(coalesce(${deckVersion.slideCount}, 0), ${part.slideCount})`,
      })
      .where(eq(deckVersion.id, versionId))
      .run();
  });
}

export function visitTimeMs(db: Db, visitId: string): number {
  const row = db
    .select({ total: sql<number>`coalesce(sum(${slideTime.ms}), 0)` })
    .from(slideTime)
    .where(eq(slideTime.visitId, visitId))
    .get();
  return row?.total ?? 0;
}

export function recordDownload(
  db: Db,
  input: { visitId: string | null; deckId: string; versionNumber: number },
): void {
  const versionId = findVersionId(db, input.deckId, input.versionNumber);
  if (!versionId) return;
  db.insert(downloadEvent)
    .values({ visitId: input.visitId, deckId: input.deckId, versionId })
    .run();
}

export function findVersionId(
  db: Db,
  deckId: string,
  number: number,
): string | undefined {
  return db
    .select({ id: deckVersion.id })
    .from(deckVersion)
    .where(and(eq(deckVersion.deckId, deckId), eq(deckVersion.number, number)))
    .get()?.id;
}

function isTeamEmail(db: Pick<Db, "select">, email: string): boolean {
  return !!db
    .select({ id: user.id })
    .from(user)
    .where(eq(sql`lower(${user.email})`, email.toLowerCase()))
    .get();
}
