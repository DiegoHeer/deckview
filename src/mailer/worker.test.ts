import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Db, openDb } from "@/db/client";
import { dueOutbox, insertOutbox, type OutboxMessage } from "@/db/outbox";
import { emailOutbox } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { logger } from "@/lib/log";
import { deliverDue, isMissingTable, type Transport } from "./worker";

const now = new Date("2026-12-08T12:00:00Z");
const FROM = "DeckView <dv@example.com>";

const message = (to: string): OutboxMessage => ({
  kind: "invite",
  to,
  subject: `Hi ${to}`,
  text: "text",
  html: "<p>html</p>",
});

let db: Db;

function fakeTransport(fail: (to: string) => Error | null = () => null) {
  const sent: Parameters<Transport["send"]>[0][] = [];
  const transport: Transport = {
    async send(msg) {
      const error = fail(msg.to);
      if (error) throw error;
      sent.push(msg);
    },
  };
  return { transport, sent };
}

function rowFor(to: string) {
  return db
    .select()
    .from(emailOutbox)
    .all()
    .find((r) => r.to === to);
}

beforeEach(() => {
  db = createTestDb();
});

afterEach(() => vi.restoreAllMocks());

describe("deliverDue", () => {
  it("sends every due row and marks it sent", async () => {
    insertOutbox(db, message("a@example.com"), now);
    insertOutbox(db, message("b@example.com"), now);
    const { transport, sent } = fakeTransport();
    expect(await deliverDue(db, transport, FROM, now)).toEqual({
      sent: 2,
      failed: 0,
    });
    expect(sent.map((m) => m.from)).toEqual([FROM, FROM]);
    expect(sent[0]).toMatchObject({
      to: "a@example.com",
      subject: "Hi a@example.com",
      text: "text",
      html: "<p>html</p>",
    });
    expect(rowFor("a@example.com")?.status).toBe("sent");
    expect(rowFor("b@example.com")?.status).toBe("sent");
  });

  it("keeps sending after one row fails", async () => {
    insertOutbox(db, message("a@example.com"), now);
    insertOutbox(db, message("b@example.com"), new Date(now.getTime() + 1));
    const { transport } = fakeTransport((to) =>
      to === "a@example.com" ? new Error("421 try later") : null,
    );
    expect(
      await deliverDue(db, transport, FROM, new Date(now.getTime() + 5)),
    ).toEqual({ sent: 1, failed: 1 });
    expect(rowFor("a@example.com")).toMatchObject({
      status: "pending",
      attempts: 1,
    });
    expect(rowFor("a@example.com")?.lastError).toContain("421");
    expect(rowFor("b@example.com")?.status).toBe("sent");
  });

  it("counts the retry wait from the failed send, not the batch start", async () => {
    insertOutbox(db, message("a@example.com"), now);
    const { transport } = fakeTransport(() => new Error("down"));
    const before = Date.now();
    await deliverDue(db, transport, FROM, now);
    const retryAt = rowFor("a@example.com")?.nextAttemptAt.getTime() ?? 0;
    expect(retryAt).toBeGreaterThanOrEqual(before + 60_000);
  });

  it("leaves rows that are not due yet", async () => {
    insertOutbox(db, message("later@example.com"), new Date(now.getTime() + 1));
    const { transport, sent } = fakeTransport();
    expect(await deliverDue(db, transport, FROM, now)).toEqual({
      sent: 0,
      failed: 0,
    });
    expect(sent).toHaveLength(0);
    expect(dueOutbox(db, new Date(now.getTime() + 1), 20)).toHaveLength(1);
  });

  it("attaches the logo when the html refers to it", async () => {
    insertOutbox(
      db,
      { ...message("a@example.com"), html: '<img src="cid:logo@deckview">' },
      now,
    );
    const { transport, sent } = fakeTransport();
    await deliverDue(db, transport, FROM, now);
    const [logo] = sent[0].attachments ?? [];
    expect(sent[0].attachments).toHaveLength(1);
    expect(logo).toMatchObject({
      cid: "logo@deckview",
      contentType: "image/png",
    });
    expect([...logo.content.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });

  it("logs when a mail fails its last attempt", async () => {
    insertOutbox(db, message("a@example.com"), now);
    const id = rowFor("a@example.com")?.id;
    db.update(emailOutbox).set({ attempts: 3 }).run();
    const spy = vi.spyOn(logger("mailer"), "error");
    const { transport } = fakeTransport(() => new Error("550 no"));
    await deliverDue(db, transport, FROM, now);
    expect(rowFor("a@example.com")?.status).toBe("failed");
    expect(spy).toHaveBeenCalledWith(
      { mailId: id, kind: "invite", attempts: 4 },
      "Mail given up",
    );
  });

  it("does not log a give-up when a retry is left", async () => {
    insertOutbox(db, message("a@example.com"), now);
    const spy = vi.spyOn(logger("mailer"), "error");
    const { transport } = fakeTransport(() => new Error("421 later"));
    await deliverDue(db, transport, FROM, now);
    expect(spy).not.toHaveBeenCalledWith(expect.anything(), "Mail given up");
  });

  it("sends old rows without a logo reference unchanged", async () => {
    insertOutbox(db, message("a@example.com"), now);
    const { transport, sent } = fakeTransport();
    await deliverDue(db, transport, FROM, now);
    expect(sent[0].attachments).toBeUndefined();
  });
});

describe("stale code mails", () => {
  const code = (): OutboxMessage => ({
    ...message("c@example.com"),
    kind: "link_code",
  });
  const MAX_AGE = 7 * 60_000;

  it("drops a code mail older than 7 minutes without sending it", async () => {
    insertOutbox(db, code(), new Date(now.getTime() - MAX_AGE - 1000));
    const { transport, sent } = fakeTransport();
    expect(await deliverDue(db, transport, FROM, now)).toEqual({
      sent: 0,
      failed: 1,
    });
    expect(sent).toHaveLength(0);
    expect(rowFor("c@example.com")).toMatchObject({
      status: "failed",
      lastError: "expired",
    });
  });

  it("logs a code mail that expired", async () => {
    insertOutbox(db, code(), new Date(now.getTime() - MAX_AGE - 1000));
    const id = rowFor("c@example.com")?.id;
    const spy = vi.spyOn(logger("mailer"), "warn");
    await deliverDue(db, fakeTransport().transport, FROM, now);
    expect(spy).toHaveBeenCalledWith(
      { mailId: id, kind: "link_code" },
      "Mail expired",
    );
  });

  it("still sends a code mail younger than 7 minutes", async () => {
    insertOutbox(db, code(), new Date(now.getTime() - MAX_AGE + 1000));
    const { transport, sent } = fakeTransport();
    await deliverDue(db, transport, FROM, now);
    expect(sent).toHaveLength(1);
  });

  it("does not expire other mail kinds", async () => {
    insertOutbox(
      db,
      message("c@example.com"),
      new Date(now.getTime() - 60 * 60_000),
    );
    const { transport, sent } = fakeTransport();
    await deliverDue(db, transport, FROM, now);
    expect(sent).toHaveLength(1);
  });
});

describe("isMissingTable", () => {
  it("is true before the migrations have run", () => {
    const empty = openDb(":memory:");
    let error: unknown;
    try {
      dueOutbox(empty, now, 1);
    } catch (e) {
      error = e;
    }
    expect(isMissingTable(error)).toBe(true);
  });

  it("is false for other errors", () => {
    expect(isMissingTable(new Error("x"))).toBe(false);
    expect(isMissingTable("no such table: email_outbox")).toBe(false);
  });
});
