import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import type { OutboxMessage } from "@/db/outbox";
import { emailOutbox } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { logger } from "@/lib/log";
import { enqueueEmail } from "./queue";
import { MAIL_SWITCHES, setMailSetting } from "./settings";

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
  vi.spyOn(logger("mail"), "error");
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
    expect(logger("mail").error).toHaveBeenCalled();
  });
});

describe("enqueueEmail with the email switches", () => {
  const rows = () => db.select().from(emailOutbox).all();

  beforeEach(smtpOn);

  it("queues nothing when the kind's switch is off", () => {
    setMailSetting(db, "invite", false);
    expect(enqueueEmail(db, message)).toBe(false);
    expect(rows()).toHaveLength(0);
  });

  it("queues nothing when the main switch is off", () => {
    setMailSetting(db, "enabled", false);
    expect(enqueueEmail(db, message)).toBe(false);
    expect(rows()).toHaveLength(0);
  });

  it("still queues a link code with everything off", () => {
    for (const key of ["enabled", ...MAIL_SWITCHES] as const) {
      setMailSetting(db, key, false);
    }
    expect(enqueueEmail(db, { ...message, kind: "link_code" })).toBe(true);
    expect(rows()).toHaveLength(1);
  });

  it("follows the gate it is given", () => {
    setMailSetting(db, "share", false);
    expect(
      enqueueEmail(db, { ...message, kind: "share", gate: "invite" }),
    ).toBe(true);
    expect(rows()).toHaveLength(1);
    expect(rows()[0].kind).toBe("share");
  });
});
