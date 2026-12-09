import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { and, count, desc, eq, gt, isNull, lt } from "drizzle-orm";
import type { Db } from "@/db/client";
import { linkCode } from "@/db/schema";
import { CODE_TTL_MS } from "./code-timing";

export const CODE_MAX_TRIES = 5;
export const CODE_RESEND_MS = 30_000;
export const CODES_PER_HOUR = 5;
const HOUR_MS = 3_600_000;
const KEEP_ROWS_MS = 24 * HOUR_MS;

type Key = { linkId: string; email: string };

export type IssueResult =
  | { ok: true; code: string }
  | { ok: false; reason: "wait" | "hourly" };

export type CheckResult =
  | { ok: true }
  | { ok: false; reason: "wrong"; triesLeft: number }
  | { ok: false; reason: "expired" };

export const randomCode = () =>
  String(randomInt(0, 1_000_000)).padStart(6, "0");

export function issueCode(
  db: Db,
  secret: string,
  key: Key,
  now = Date.now(),
  generate = randomCode,
): IssueResult {
  return db.transaction((tx) => {
    deleteOldRows(tx, now);
    const refusal = sendRefusal(tx, key, now);
    if (refusal) return { ok: false, reason: refusal };
    expireUnusedCodes(tx, key, now);
    const code = generate();
    tx.insert(linkCode)
      .values({
        ...key,
        codeHash: hashCode(secret, key, code),
        expiresAt: new Date(now + CODE_TTL_MS),
        createdAt: new Date(now),
      })
      .run();
    return { ok: true, code };
  });
}

export function checkCode(
  db: Db,
  secret: string,
  key: Key,
  input: string,
  now = Date.now(),
): CheckResult {
  return db.transaction((tx) => {
    const row = newestUnusedCode(tx, key);
    if (!row || row.expiresAt.getTime() <= now) return expired;
    if (row.attempts >= CODE_MAX_TRIES) return expired;
    const given = hashCode(secret, key, input.replace(/\D/g, ""));
    if (sameHash(given, row.codeHash)) {
      tx.update(linkCode)
        .set({ usedAt: new Date(now) })
        .where(eq(linkCode.id, row.id))
        .run();
      return { ok: true };
    }
    const attempts = row.attempts + 1;
    tx.update(linkCode).set({ attempts }).where(eq(linkCode.id, row.id)).run();
    return { ok: false, reason: "wrong", triesLeft: CODE_MAX_TRIES - attempts };
  });
}

const expired = { ok: false, reason: "expired" } as const;

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

function hashCode(secret: string, key: Key, code: string): string {
  return createHmac("sha256", secret)
    .update(`code:${key.linkId}:${key.email}:${code}`)
    .digest("base64url");
}

function sameHash(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

const forKey = (key: Key) =>
  and(eq(linkCode.linkId, key.linkId), eq(linkCode.email, key.email));

function deleteOldRows(tx: Tx, now: number): void {
  tx.delete(linkCode)
    .where(lt(linkCode.createdAt, new Date(now - KEEP_ROWS_MS)))
    .run();
}

function sentSince(tx: Tx, key: Key, since: number): number {
  const [row] = tx
    .select({ n: count() })
    .from(linkCode)
    .where(and(forKey(key), gt(linkCode.createdAt, new Date(since))))
    .all();
  return row.n;
}

function sendRefusal(tx: Tx, key: Key, now: number): "wait" | "hourly" | null {
  if (sentSince(tx, key, now - CODE_RESEND_MS) > 0) return "wait";
  if (sentSince(tx, key, now - HOUR_MS) >= CODES_PER_HOUR) return "hourly";
  return null;
}

function expireUnusedCodes(tx: Tx, key: Key, now: number): void {
  tx.update(linkCode)
    .set({ expiresAt: new Date(now) })
    .where(and(forKey(key), isNull(linkCode.usedAt)))
    .run();
}

function newestUnusedCode(tx: Tx, key: Key) {
  return tx
    .select()
    .from(linkCode)
    .where(and(forKey(key), isNull(linkCode.usedAt)))
    .orderBy(desc(linkCode.createdAt))
    .limit(1)
    .get();
}
