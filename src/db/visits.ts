import { and, eq, sql } from "drizzle-orm";
import type { Db } from "./client";
import { type LinkVisit, linkVisit, user } from "./schema";

// A visit takes slide reports and downloads for this long after it starts.
export const VISIT_TTL_MS = 12 * 3600_000;

type NewVisit = {
  linkId: string;
  deckId: string;
  email: string | null;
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

function isTeamEmail(db: Pick<Db, "select">, email: string): boolean {
  return !!db
    .select({ id: user.id })
    .from(user)
    .where(eq(sql`lower(${user.email})`, email.toLowerCase()))
    .get();
}
