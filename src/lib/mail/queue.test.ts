import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import type { OutboxMessage } from "@/db/outbox";
import { emailOutbox } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { enqueueEmail } from "./queue";

const message: OutboxMessage = {
  kind: "invite",
  to: "new@example.com",
  subject: "Invited",
  text: "text",
  html: "<p>html</p>",
};

let db: Db;

beforeEach(() => {
  db = createTestDb();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function smtpOn() {
  vi.stubEnv("SMTP_HOST", "mail.example.com");
  vi.stubEnv("SMTP_FROM", "dv@example.com");
}

describe("enqueueEmail", () => {
  it("queues nothing while SMTP is off", () => {
    vi.stubEnv("SMTP_HOST", "");
    expect(enqueueEmail(db, message)).toBe(false);
    expect(db.select().from(emailOutbox).all()).toHaveLength(0);
  });

  it("queues nothing while SMTP is half set", () => {
    vi.stubEnv("SMTP_HOST", "mail.example.com");
    vi.stubEnv("SMTP_FROM", "");
    expect(enqueueEmail(db, message)).toBe(false);
    expect(db.select().from(emailOutbox).all()).toHaveLength(0);
  });

  it("queues one pending row while SMTP is on", () => {
    smtpOn();
    expect(enqueueEmail(db, message)).toBe(true);
    const rows = db.select().from(emailOutbox).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ ...message, status: "pending" });
  });

  it("returns false and logs when the insert fails", () => {
    smtpOn();
    db.$client.close();
    expect(enqueueEmail(db, message)).toBe(false);
    expect(console.error).toHaveBeenCalled();
  });
});
