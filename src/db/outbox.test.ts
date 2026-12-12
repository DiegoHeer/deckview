import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "./client";
import {
  dueOutbox,
  hasRecentOutbox,
  insertOutbox,
  markAttemptFailed,
  markSent,
  type OutboxMessage,
  purgeOutbox,
} from "./outbox";
import { emailOutbox } from "./schema";
import { createTestDb } from "./test-db";

const MIN = 60_000;
const now = new Date("2026-12-08T12:00:00Z");
const at = (ms: number) => new Date(now.getTime() + ms);

const message: OutboxMessage = {
  kind: "link_opened",
  to: "owner@example.com",
  subject: "Opened",
  text: "text",
  html: "<p>html</p>",
  refKey: "link-1",
};

let db: Db;

function onlyRow() {
  const rows = db.select().from(emailOutbox).all();
  expect(rows).toHaveLength(1);
  return rows[0];
}

beforeEach(() => {
  db = createTestDb();
});

describe("outbox", () => {
  it("makes a new row due at once", () => {
    insertOutbox(db, message, now);
    const due = dueOutbox(db, now, 20);
    expect(due).toHaveLength(1);
    expect(due[0]).toMatchObject({
      ...message,
      status: "pending",
      attempts: 0,
    });
  });

  it("retries after 1 minute after the first failure", () => {
    insertOutbox(db, message, now);
    const { id } = onlyRow();
    markAttemptFailed(db, id, "421 try later", now);
    expect(onlyRow()).toMatchObject({
      status: "pending",
      attempts: 1,
      lastError: "421 try later",
      nextAttemptAt: at(MIN),
    });
    expect(dueOutbox(db, at(MIN - 1), 20)).toHaveLength(0);
    expect(dueOutbox(db, at(MIN), 20)).toHaveLength(1);
  });

  it("waits 5 and 30 minutes, then gives up after the 4th failure", () => {
    insertOutbox(db, message, now);
    const { id } = onlyRow();
    markAttemptFailed(db, id, "e1", now);
    markAttemptFailed(db, id, "e2", now);
    expect(onlyRow().nextAttemptAt).toEqual(at(5 * MIN));
    expect(markAttemptFailed(db, id, "e3", now)).toEqual({ givenUp: false });
    expect(onlyRow().nextAttemptAt).toEqual(at(30 * MIN));
    expect(markAttemptFailed(db, id, "e4", now)).toEqual({ givenUp: true });
    expect(onlyRow()).toMatchObject({
      status: "failed",
      attempts: 4,
      lastError: "e4",
    });
    expect(dueOutbox(db, at(999 * MIN), 20)).toHaveLength(0);
  });

  it("marks a row sent", () => {
    insertOutbox(db, message, now);
    markSent(db, onlyRow().id, now);
    expect(onlyRow()).toMatchObject({ status: "sent", sentAt: now });
    expect(dueOutbox(db, now, 20)).toHaveLength(0);
  });

  it("returns due rows oldest first, up to the limit", () => {
    insertOutbox(db, { ...message, to: "b@example.com" }, at(1));
    insertOutbox(db, { ...message, to: "a@example.com" }, now);
    insertOutbox(db, { ...message, to: "c@example.com" }, at(2));
    expect(dueOutbox(db, at(5), 2).map((r) => r.to)).toEqual([
      "a@example.com",
      "b@example.com",
    ]);
  });

  it("finds a recent row by kind and key", () => {
    insertOutbox(db, message, now);
    // 14 and 16 minutes after the row, looking back 15 minutes.
    expect(hasRecentOutbox(db, "link_opened", "link-1", at(-MIN))).toBe(true);
    expect(hasRecentOutbox(db, "link_opened", "link-1", at(MIN))).toBe(false);
    expect(hasRecentOutbox(db, "link_opened", "link-2", at(-MIN))).toBe(false);
    expect(hasRecentOutbox(db, "invite", "link-1", at(-MIN))).toBe(false);
  });

  it("purges old sent and failed rows, never pending ones", () => {
    insertOutbox(db, { ...message, to: "sent@example.com" }, now);
    insertOutbox(db, { ...message, to: "failed@example.com" }, now);
    insertOutbox(db, { ...message, to: "pending@example.com" }, now);
    const rows = db.select().from(emailOutbox).all();
    const id = (to: string) => rows.find((r) => r.to === to)?.id as string;
    markSent(db, id("sent@example.com"), now);
    db.update(emailOutbox)
      .set({ status: "failed" })
      .where(eq(emailOutbox.id, id("failed@example.com")))
      .run();
    expect(purgeOutbox(db, at(-MIN))).toBe(0);
    expect(purgeOutbox(db, at(MIN))).toBe(2);
    expect(
      db
        .select()
        .from(emailOutbox)
        .all()
        .map((r) => r.to),
    ).toEqual(["pending@example.com"]);
  });
});
