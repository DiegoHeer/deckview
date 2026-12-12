import { and, asc, eq, gte, lt, lte, ne } from "drizzle-orm";
import type { Db } from "./client";
import { emailOutbox, type MAIL_KINDS } from "./schema";

export type MailKind = (typeof MAIL_KINDS)[number];

export type OutboxMessage = {
  kind: MailKind;
  to: string;
  subject: string;
  text: string;
  html: string;
  refKey?: string;
};

export type OutboxRow = typeof emailOutbox.$inferSelect;

// Wait before attempt 2, 3 and 4. A failure after the last one gives up.
export const RETRY_DELAYS_MS = [60_000, 300_000, 1_800_000];

export function insertOutbox(
  db: Db,
  message: OutboxMessage,
  now = new Date(),
): void {
  db.insert(emailOutbox)
    .values({ ...message, nextAttemptAt: now, createdAt: now })
    .run();
}

export function hasRecentOutbox(
  db: Db,
  kind: MailKind,
  refKey: string,
  since: Date,
): boolean {
  const row = db
    .select({ id: emailOutbox.id })
    .from(emailOutbox)
    .where(
      and(
        eq(emailOutbox.kind, kind),
        eq(emailOutbox.refKey, refKey),
        gte(emailOutbox.createdAt, since),
      ),
    )
    .get();
  return row !== undefined;
}

export function dueOutbox(db: Db, now: Date, limit: number): OutboxRow[] {
  return db
    .select()
    .from(emailOutbox)
    .where(
      and(
        eq(emailOutbox.status, "pending"),
        lte(emailOutbox.nextAttemptAt, now),
      ),
    )
    .orderBy(asc(emailOutbox.createdAt))
    .limit(limit)
    .all();
}

export function markSent(db: Db, id: string, now = new Date()): void {
  db.update(emailOutbox)
    .set({ status: "sent", sentAt: now, lastError: null })
    .where(eq(emailOutbox.id, id))
    .run();
}

export function markGivenUp(db: Db, id: string, reason: string): void {
  db.update(emailOutbox)
    .set({ status: "failed", lastError: reason })
    .where(eq(emailOutbox.id, id))
    .run();
}

export function markAttemptFailed(
  db: Db,
  id: string,
  error: string,
  now = new Date(),
): { givenUp: boolean } {
  const row = db
    .select({ attempts: emailOutbox.attempts })
    .from(emailOutbox)
    .where(eq(emailOutbox.id, id))
    .get();
  if (!row) return { givenUp: false };
  const attempts = row.attempts + 1;
  const delay = RETRY_DELAYS_MS[attempts - 1];
  db.update(emailOutbox)
    .set(
      delay === undefined
        ? { attempts, lastError: error, status: "failed" }
        : {
            attempts,
            lastError: error,
            nextAttemptAt: new Date(now.getTime() + delay),
          },
    )
    .where(eq(emailOutbox.id, id))
    .run();
  return { givenUp: delay === undefined };
}

export function purgeOutbox(db: Db, olderThan: Date): number {
  return db
    .delete(emailOutbox)
    .where(
      and(
        ne(emailOutbox.status, "pending"),
        lt(emailOutbox.createdAt, olderThan),
      ),
    )
    .run().changes;
}
